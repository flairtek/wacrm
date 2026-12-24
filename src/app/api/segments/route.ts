import { NextResponse } from 'next/server'
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { hasAnySegmentFilter, normalizeSegmentFilters } from '@/lib/segments'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

// Saved contact segments — named reusable audience filters shared
// across the account. Mirrors the quick-replies route: RLS-scoped
// read via the user client, service-role write after a role check.

export async function GET() {
  try {
    const { supabase } = await getCurrentAccount()
    const { data, error } = await supabase
      .from('contact_segments')
      .select('*')
      .order('name')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ segments: data ?? [] })
  } catch (err) {
    return toErrorResponse(err)
  }
}

export async function POST(request: Request) {
  let ctx
  try {
    ctx = await requireRole('agent')
  } catch (err) {
    return toErrorResponse(err)
  }

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: t('common.invalidJson') }, { status: 400 })

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) {
    return NextResponse.json({ error: t('segments.nameRequired') }, { status: 400 })
  }
  const filters = normalizeSegmentFilters(body.filters)
  if (!hasAnySegmentFilter(filters)) {
    return NextResponse.json({ error: t('segments.filterRequired') }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin()
    .from('contact_segments')
    .insert({ account_id: ctx.accountId, user_id: ctx.userId, name, filters })
    .select()
    .single()

  if (error) {
    const status = error.code === '23505' ? 409 : 500
    return NextResponse.json(
      { error: status === 409 ? t('segments.nameTaken') : error.message },
      { status },
    )
  }
  return NextResponse.json({ segment: data }, { status: 201 })
}
