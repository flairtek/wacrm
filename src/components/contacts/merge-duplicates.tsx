'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { fetchAllPages } from '@/lib/supabase/paged-query';
import { groupPossibleDuplicates } from '@/lib/contacts/merge-duplicates';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, Merge } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface MergeContact {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  company: string | null;
  created_at: string;
}

interface Counts {
  conversations: number;
  notes: number;
  deals: number;
  tags: number;
}

interface MergeDuplicatesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMerged?: () => void;
}

/**
 * Possible-duplicate finder + human-confirmed merge. Groups contacts
 * sharing the same last-10-digit number (prefix variants like +91 /
 * 0 / bare), previews both sides with child-record counts, and merges
 * via the merge_contacts RPC (migration 050), which re-points
 * conversations/messages/notes/deals/tags and writes an audit row.
 * Nothing merges without an explicit confirm per pair.
 */
export function MergeDuplicates({ open, onOpenChange, onMerged }: MergeDuplicatesProps) {
  const t = useTranslations('Contacts.merge');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-popover text-popover-foreground sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-popover-foreground">{t('title')}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {t('desc')}
          </DialogDescription>
        </DialogHeader>
        {open && <MergePanel onMerged={onMerged} />}
      </DialogContent>
    </Dialog>
  );
}

function MergePanel({ onMerged }: { onMerged?: () => void }) {
  const t = useTranslations('Contacts.merge');
  const [groups, setGroups] = useState<{ key: string; contacts: MergeContact[] }[]>([]);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [survivorByKey, setSurvivorByKey] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const contacts = await fetchAllPages<MergeContact>((from, to) =>
        supabase
          .from('contacts')
          .select('id, name, phone, email, company, created_at')
          .order('created_at', { ascending: true })
          .range(from, to),
      );
      const found = groupPossibleDuplicates(contacts);
      setGroups(found);
      // Default survivor: oldest contact in each group.
      setSurvivorByKey(
        Object.fromEntries(found.map((g) => [g.key, g.contacts[0].id])),
      );

      const ids = found.flatMap((g) => g.contacts.map((c) => c.id));
      const next: Record<string, Counts> = {};
      await Promise.all(
        ids.map(async (id) => {
          const [conv, notes, deals, tags] = await Promise.all([
            supabase.from('conversations').select('id', { count: 'exact', head: true }).eq('contact_id', id),
            supabase.from('contact_notes').select('id', { count: 'exact', head: true }).eq('contact_id', id),
            supabase.from('deals').select('id', { count: 'exact', head: true }).eq('contact_id', id),
            supabase.from('contact_tags').select('id', { count: 'exact', head: true }).eq('contact_id', id),
          ]);
          next[id] = {
            conversations: conv.count ?? 0,
            notes: notes.count ?? 0,
            deals: deals.count ?? 0,
            tags: tags.count ?? 0,
          };
        }),
      );
      setCounts(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount fetch
    load();
  }, [load]);

  async function merge(group: { key: string; contacts: MergeContact[] }) {
    const survivorId = survivorByKey[group.key] ?? group.contacts[0].id;
    const losers = group.contacts.filter((c) => c.id !== survivorId);
    const survivor = group.contacts.find((c) => c.id === survivorId);
    if (
      !window.confirm(
        t('confirm', {
          count: losers.length,
          name: survivor?.name || survivor?.phone || '',
        }),
      )
    ) {
      return;
    }
    setMergingKey(group.key);
    try {
      const supabase = createClient();
      for (const loser of losers) {
        const { error } = await supabase.rpc('merge_contacts', {
          p_survivor: survivorId,
          p_loser: loser.id,
        });
        if (error) {
          toast.error(t('mergeError', { message: error.message }));
          return;
        }
      }
      toast.success(t('merged'));
      onMerged?.();
      await load();
    } finally {
      setMergingKey(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  if (groups.length === 0) {
    return <p className="py-4 text-sm text-muted-foreground">{t('none')}</p>;
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div
          key={group.key}
          className="space-y-3 rounded-xl border border-border bg-card/50 p-4"
        >
          <p className="text-xs font-medium text-muted-foreground">
            {t('sameNumber', { number: group.key })}
          </p>
          <ul className="space-y-2">
            {group.contacts.map((contact) => {
              const c = counts[contact.id];
              const isSurvivor =
                (survivorByKey[group.key] ?? group.contacts[0].id) === contact.id;
              return (
                <li
                  key={contact.id}
                  className={`rounded-lg border p-3 ${
                    isSurvivor
                      ? 'border-primary/40 bg-primary/5'
                      : 'border-border bg-muted/40'
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="radio"
                      name={`survivor-${group.key}`}
                      checked={isSurvivor}
                      onChange={() =>
                        setSurvivorByKey((prev) => ({ ...prev, [group.key]: contact.id }))
                      }
                      className="mt-1"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {contact.name || t('unnamed')}
                        {isSurvivor && (
                          <span className="ml-2 text-xs text-primary">{t('keep')}</span>
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {contact.phone}
                        {contact.company ? ` · ${contact.company}` : ''}
                        {contact.email ? ` · ${contact.email}` : ''}
                      </span>
                      {c && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t('counts', {
                            conversations: c.conversations,
                            notes: c.notes,
                            deals: c.deals,
                            tags: c.tags,
                          })}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <Button
            onClick={() => merge(group)}
            disabled={mergingKey === group.key}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {mergingKey === group.key ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Merge className="h-4 w-4" />
            )}
            {t('mergeBtn')}
          </Button>
        </div>
      ))}
    </div>
  );
}
