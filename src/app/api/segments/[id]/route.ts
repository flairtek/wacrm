import { NextResponse } from 'next/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { hasAnySegmentFilter, normalizeSegmentFilters } from '@/lib/segments'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

// Update / delete one saved segment. Account-scoped on every
// mutation (service-role client bypasses RLS, so role + account
// scope are enforced here, mirroring quick-replies).

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  let ctx
  try {
    ctx = await requireRole('agent')
  } catch (err) {
    return toErrorResponse(err)
  }

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: t('common.invalidJson') }, { status: 400 })

  const update: Record<string, unknown> = {}
  if (typeof body.name === 'string') {
    const name = body.name.trim()
    if (!name) return NextResponse.json({ error: t('segments.nameRequired') }, { status: 400 })
    update.name = name
  }
  if ('filters' in body) {
    const filters = normalizeSegmentFilters(body.filters)
    if (!hasAnySegmentFilter(filters)) {
      return NextResponse.json({ error: t('segments.filterRequired') }, { status: 400 })
    }
    update.filters = filters
  }
  if (Object.keys(update).length === 0) return NextResponse.json({ ok: true })

  const { error } = await supabaseAdmin()
    .from('contact_segments')
    .update(update)
    .eq('id', id)
    .eq('account_id', ctx.accountId)
  if (error) {
    const status = error.code === '23505' ? 409 : 500
    return NextResponse.json(
      { error: status === 409 ? t('segments.nameTaken') : error.message },
      { status },
    )
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  let ctx
  try {
    ctx = await requireRole('agent')
  } catch (err) {
    return toErrorResponse(err)
  }

  const { error } = await supabaseAdmin()
    .from('contact_segments')
    .delete()
    .eq('id', id)
    .eq('account_id', ctx.accountId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
