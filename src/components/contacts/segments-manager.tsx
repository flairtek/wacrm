'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import type { Tag } from '@/types';
import {
  EMPTY_SEGMENT_FILTERS,
  normalizeSegmentFilters,
  type ContactSegment,
  type SegmentFilters,
} from '@/lib/segments';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Stage {
  id: string;
  name: string;
}

interface SegmentsManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Saved contact segments: named, reusable audience filters (tags,
 * pipeline stages, last activity) for broadcasts. Account-scoped via
 * /api/segments. Names are user-created per brand account.
 */
export function SegmentsManager({ open, onOpenChange }: SegmentsManagerProps) {
  const t = useTranslations('Contacts.segments');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-popover text-popover-foreground sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-popover-foreground">{t('title')}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {t('desc')}
          </DialogDescription>
        </DialogHeader>
        {open && <SegmentsPanel />}
      </DialogContent>
    </Dialog>
  );
}

function SegmentsPanel() {
  const t = useTranslations('Contacts.segments');
  const [segments, setSegments] = useState<ContactSegment[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [filters, setFilters] = useState<SegmentFilters>(EMPTY_SEGMENT_FILTERS);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [segRes, tagRes, stageRes] = await Promise.all([
        fetch('/api/segments').then((r) => r.json()),
        supabase.from('tags').select('*').order('name'),
        supabase.from('pipeline_stages').select('id, name').order('position'),
      ]);
      setSegments(
        (segRes.segments ?? []).map((s: ContactSegment) => ({
          ...s,
          filters: normalizeSegmentFilters(s.filters),
        })),
      );
      setTags(tagRes.data ?? []);
      setStages(stageRes.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount fetch, same pattern as custom-fields-manager
    load();
  }, [load]);

  function startEdit(segment: ContactSegment) {
    setEditingId(segment.id);
    setName(segment.name);
    setFilters(segment.filters);
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setFilters(EMPTY_SEGMENT_FILTERS);
  }

  function toggle(list: 'tagIds' | 'stageIds', id: string) {
    setFilters((f) => ({
      ...f,
      [list]: f[list].includes(id)
        ? f[list].filter((x) => x !== id)
        : [...f[list], id],
    }));
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(
        editingId ? `/api/segments/${editingId}` : '/api/segments',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, filters }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? t('saveError'));
        return;
      }
      toast.success(editingId ? t('updated') : t('created'));
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function remove(segment: ContactSegment) {
    if (!window.confirm(t('deleteConfirm', { name: segment.name }))) return;
    const res = await fetch(`/api/segments/${segment.id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(t('deleteError'));
      return;
    }
    if (editingId === segment.id) resetForm();
    await load();
  }

  function describe(segment: ContactSegment): string {
    const parts: string[] = [];
    const tagNames = tags
      .filter((tag) => segment.filters.tagIds.includes(tag.id))
      .map((tag) => tag.name);
    if (tagNames.length) parts.push(tagNames.join(', '));
    const stageNames = stages
      .filter((s) => segment.filters.stageIds.includes(s.id))
      .map((s) => s.name);
    if (stageNames.length) parts.push(stageNames.join(', '));
    if (segment.filters.activityMode && segment.filters.activityDays) {
      parts.push(
        t(
          segment.filters.activityMode === 'active_within'
            ? 'activeWithinDays'
            : 'inactiveForDays',
          { days: segment.filters.activityDays },
        ),
      );
    }
    return parts.join(' · ');
  }

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {segments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="space-y-2">
          {segments.map((segment) => (
            <li
              key={segment.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card/50 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {segment.name}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {describe(segment)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => startEdit(segment)}
                  className="border-border text-muted-foreground"
                  aria-label={t('edit')}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => remove(segment)}
                  className="border-border text-muted-foreground"
                  aria-label={t('delete')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-4 rounded-xl border border-border bg-card/50 p-4">
        <p className="text-sm font-medium text-foreground">
          {editingId ? t('editTitle') : t('createTitle')}
        </p>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('namePlaceholder')}
          className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
        />

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t('tags')}</p>
          <div className="flex flex-wrap gap-2">
            {tags.length === 0 && (
              <p className="text-xs text-muted-foreground">{t('noTags')}</p>
            )}
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggle('tagIds', tag.id)}
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                  filters.tagIds.includes(tag.id)
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-muted-foreground'
                }`}
              >
                <span
                  className="mr-1.5 h-2 w-2 rounded-full"
                  style={{ backgroundColor: tag.color }}
                />
                {tag.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t('stages')}</p>
          <div className="flex flex-wrap gap-2">
            {stages.length === 0 && (
              <p className="text-xs text-muted-foreground">{t('noStages')}</p>
            )}
            {stages.map((stage) => (
              <button
                key={stage.id}
                type="button"
                onClick={() => toggle('stageIds', stage.id)}
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                  filters.stageIds.includes(stage.id)
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-muted-foreground'
                }`}
              >
                {stage.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            value={filters.activityMode ?? ''}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                activityMode:
                  e.target.value === 'active_within' ||
                  e.target.value === 'inactive_for'
                    ? e.target.value
                    : null,
                activityDays: e.target.value ? (f.activityDays ?? 30) : null,
              }))
            }
            className="h-9 rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary"
          >
            <option value="">{t('activityAny')}</option>
            <option value="active_within">{t('activityActive')}</option>
            <option value="inactive_for">{t('activityInactive')}</option>
          </select>
          <Input
            type="number"
            min={1}
            max={3650}
            disabled={!filters.activityMode}
            value={filters.activityDays ?? ''}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                activityDays: e.target.value ? Number(e.target.value) : null,
              }))
            }
            placeholder={t('daysPlaceholder')}
            className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex gap-2">
          <Button
            onClick={save}
            disabled={saving || !name.trim()}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingId ? t('save') : t('create')}
          </Button>
          {editingId && (
            <Button
              variant="outline"
              onClick={resetForm}
              className="border-border text-muted-foreground"
            >
              {t('cancel')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
