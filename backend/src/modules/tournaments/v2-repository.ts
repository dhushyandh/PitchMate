import type { SupabaseClient } from '@supabase/supabase-js';
import type { TournamentRole } from '../../../../shared/tournament/lifecycle.ts';

export interface VenueRow {
  id: string;
  tournament_id: string;
  name: string;
  location: string;
  timezone: string;
  open_minutes: number;
  close_minutes: number;
  unavailable_dates: string[];
  created_at: string;
}

export interface MemberRow {
  id: string;
  tournament_id: string;
  user_id: string;
  role: TournamentRole;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AwardRow {
  id: string;
  tournament_id: string;
  award_id: string;
  title: string;
  player_key: string;
  player_name: string;
  team_name: string;
  value_label: string;
  is_override: boolean;
  reason: string;
  confirmed_by: string | null;
  confirmed_at: string;
}

export interface AnnouncementRow {
  id: string;
  tournament_id: string;
  author_id: string | null;
  title: string;
  body: string;
  visibility: 'public' | 'participants' | 'organizers';
  created_at: string;
}

export interface ActivityRow {
  id: string;
  tournament_id: string;
  actor_id: string | null;
  action: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TournamentV2Repository {
  getRole(tournamentId: string, userId: string): Promise<TournamentRole | null>;

  listVenues(tournamentId: string): Promise<VenueRow[]>;
  createVenue(row: Omit<VenueRow, 'id' | 'created_at'>): Promise<VenueRow>;
  deleteVenue(tournamentId: string, venueId: string): Promise<boolean>;

  listMembers(tournamentId: string): Promise<MemberRow[]>;
  upsertMember(row: { tournament_id: string; user_id: string; role: TournamentRole; invited_by: string }): Promise<MemberRow>;
  removeMember(tournamentId: string, userId: string): Promise<boolean>;

  follow(tournamentId: string, userId: string): Promise<void>;
  unfollow(tournamentId: string, userId: string): Promise<void>;
  listFollowedIds(userId: string): Promise<string[]>;

  listAwards(tournamentId: string): Promise<AwardRow[]>;
  upsertAward(row: Omit<AwardRow, 'id' | 'confirmed_at'>): Promise<AwardRow>;

  listAnnouncements(tournamentId: string, visibilities: readonly AnnouncementRow['visibility'][]): Promise<AnnouncementRow[]>;
  createAnnouncement(row: Omit<AnnouncementRow, 'id' | 'created_at'>): Promise<AnnouncementRow>;
  deleteAnnouncement(tournamentId: string, announcementId: string): Promise<boolean>;

  logActivity(row: Omit<ActivityRow, 'id' | 'created_at'>): Promise<ActivityRow>;
  listActivity(tournamentId: string, limit?: number): Promise<ActivityRow[]>;
}

export function createSupabaseTournamentV2Repo(client: SupabaseClient): TournamentV2Repository {
  const must = <T>(res: { data: T; error: { message: string } | null }): T => {
    if (res.error) throw new Error(res.error.message);
    return res.data;
  };

  return {
    async getRole(tournamentId, userId) {
      const owner = await client
        .from('live_tournaments')
        .select('owner_id,published')
        .eq('id', tournamentId)
        .maybeSingle();
      if (owner.error) throw new Error(owner.error.message);
      if (!owner.data) return null;
      if (owner.data.owner_id === userId) return 'OWNER';
      const mem = await client
        .from('tournament_members')
        .select('role')
        .eq('tournament_id', tournamentId)
        .eq('user_id', userId)
        .maybeSingle();
      if (mem.error) throw new Error(mem.error.message);
      // A legacy membership row can contain OWNER even for a different account.
      // It must never override the canonical owner checked above.
      const membership = mem.data?.role as TournamentRole | undefined;
      if (membership && membership !== 'OWNER') return membership;
      return owner.data.published ? 'VIEWER' : null;
    },

    async listVenues(tournamentId) {
      return must(
        await client.from('tournament_venues').select('*').eq('tournament_id', tournamentId).order('created_at', { ascending: true })
      ) as VenueRow[];
    },
    async createVenue(row) {
      return must(await client.from('tournament_venues').insert(row).select('*').single()) as VenueRow;
    },
    async deleteVenue(tournamentId, venueId) {
      const res = await client
        .from('tournament_venues')
        .delete()
        .eq('tournament_id', tournamentId)
        .eq('id', venueId)
        .select('id');
      if (res.error) throw new Error(res.error.message);
      return (res.data?.length ?? 0) > 0;
    },

    async listMembers(tournamentId) {
      return must(
        await client.from('tournament_members').select('*').eq('tournament_id', tournamentId).order('created_at', { ascending: true })
      ) as MemberRow[];
    },
    async upsertMember(row) {
      return must(
        await client
          .from('tournament_members')
          .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'tournament_id,user_id' })
          .select('*')
          .single()
      ) as MemberRow;
    },
    async removeMember(tournamentId, userId) {
      const res = await client
        .from('tournament_members')
        .delete()
        .eq('tournament_id', tournamentId)
        .eq('user_id', userId)
        .select('id');
      if (res.error) throw new Error(res.error.message);
      return (res.data?.length ?? 0) > 0;
    },

    async follow(tournamentId, userId) {
      must(
        await client
          .from('tournament_followers')
          .upsert({ tournament_id: tournamentId, user_id: userId }, { onConflict: 'tournament_id,user_id' })
      );
    },
    async unfollow(tournamentId, userId) {
      must(
        await client
          .from('tournament_followers')
          .delete()
          .eq('tournament_id', tournamentId)
          .eq('user_id', userId)
      );
    },
    async listFollowedIds(userId) {
      const rows = must(
        await client
          .from('tournament_followers')
          .select('tournament_id')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
      ) as { tournament_id: string }[];
      return rows.map((r) => r.tournament_id);
    },

    async listAwards(tournamentId) {
      return must(
        await client.from('tournament_awards').select('*').eq('tournament_id', tournamentId).order('confirmed_at', { ascending: false })
      ) as AwardRow[];
    },
    async upsertAward(row) {
      return must(
        await client
          .from('tournament_awards')
          .upsert({ ...row, confirmed_at: new Date().toISOString() }, { onConflict: 'tournament_id,award_id' })
          .select('*')
          .single()
      ) as AwardRow;
    },

    async listAnnouncements(tournamentId, visibilities) {
      return must(
        await client
          .from('tournament_announcements')
          .select('*')
          .eq('tournament_id', tournamentId)
          .in('visibility', [...visibilities])
          .order('created_at', { ascending: false })
          .limit(50)
      ) as AnnouncementRow[];
    },
    async createAnnouncement(row) {
      return must(await client.from('tournament_announcements').insert(row).select('*').single()) as AnnouncementRow;
    },
    async deleteAnnouncement(tournamentId, announcementId) {
      const res = await client
        .from('tournament_announcements')
        .delete()
        .eq('tournament_id', tournamentId)
        .eq('id', announcementId)
        .select('id');
      if (res.error) throw new Error(res.error.message);
      return (res.data?.length ?? 0) > 0;
    },

    async logActivity(row) {
      return must(await client.from('tournament_activity_logs').insert(row).select('*').single()) as ActivityRow;
    },
    async listActivity(tournamentId, limit = 50) {
      return must(
        await client
          .from('tournament_activity_logs')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('created_at', { ascending: false })
          .limit(Math.min(100, Math.max(1, limit)))
      ) as ActivityRow[];
    },
  };
}
