import { useInfiniteQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/apiClient';

// Lead lists behind the Modules menu, from the same endpoints the web CRM's
// pages use (VLOQ-CRM-FRONTEND UniversalTable, draft-leads-table, misc module).

export type LeadSource =
  | {
      kind: 'stage';
      /** "Type 1".."Type 17", or "ALL" for Overall Leads. */
      tag: string;
      pendingServices?: boolean;
      includeComplaintPlaceholders?: boolean;
      activityStatus?: string;
    }
  | { kind: 'draft' }
  | { kind: 'misc'; status: string };

export interface ModuleLead {
  key: string;
  id: number;
  code: string | null;
  name: string;
  phone: string | null;
  altPhone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  siteMapLink: string | null;
  siteType: string | null;
  source: string | null;
  architect: string | null;
  designerRemark: string | null;
  furnitureTypes: string[];
  furnitureStructures: string[];
  salesExecutive: string | null;
  siteSupervisor: string | null;
  stageTag: string | null;
  franchise: string | null;
  createdAt: string | null;
  /** Misc item type / short note. */
  note: string | null;
  priority: string | null;
}

export interface LeadScope {
  vendorId: number;
  userId: number;
  userType: string;
  franchiseId?: number;
  /** Super-admin / admin / auditor see every lead, like the web's overall view. */
  overall: boolean;
}

const PAGE_SIZE = 20;

type Named = { user_name?: string | null } | null | undefined;

type Raw = Record<string, unknown> & {
  id: number;
  lead_code?: string | null;
  firstname?: string | null;
  lastname?: string | null;
  contact_no?: string | null;
  country_code?: string | null;
  alt_contact_no?: string | null;
  email?: string | null;
  city?: string | null;
  site_address?: string | null;
  site_map_link?: string | null;
  archetech_name?: string | null;
  designer_remark?: string | null;
  created_at?: string | null;
  priority?: string | null;
  statusType?: { tag?: string | null } | null;
  franchise?: { franchise_name?: string | null } | null;
  assignedTo?: Named;
  siteType?: { type?: string | null } | null;
  source?: { type?: string | null } | null;
  userMappings?: {
    type?: string | null;
    status?: string | null;
    user?: Named;
    userMaster?: Named;
  }[];
  productMappings?: { productType?: { type?: string | null } | null }[];
  leadProductStructureMapping?: { productStructure?: { type?: string | null } | null }[];
};

const fullName = (r: Raw) =>
  [r.firstname, r.lastname].filter(Boolean).join(' ').trim() || 'Unnamed';

const phoneOf = (no?: string | null, cc?: string | null) =>
  no ? `${cc ? `+${cc} ` : ''}${no}` : null;

const unique = (xs: (string | null | undefined)[]) => [
  ...new Set(xs.map((x) => (x ?? '').trim()).filter(Boolean)),
];

// Same derivations as the web table (UniversalTable.tsx).
const stripRole = (name: string | null | undefined, role: RegExp) =>
  name ? name.replace(role, '').trim() : null;

function fromLead(r: Raw, note: string | null = null, key = `l-${r.id}`): ModuleLead {
  const supervisor = r.userMappings?.find(
    (m) =>
      String(m.type ?? '').toLowerCase() === 'site-supervisor' &&
      String(m.status ?? 'active').toLowerCase() === 'active',
  );
  return {
    key,
    id: r.id,
    code: r.lead_code ?? null,
    name: fullName(r),
    phone: phoneOf(r.contact_no, r.country_code),
    altPhone: phoneOf(r.alt_contact_no),
    email: r.email ?? null,
    city: r.city ?? null,
    address: r.site_address ?? null,
    siteMapLink: r.site_map_link ?? null,
    siteType: r.siteType?.type ?? null,
    source: r.source?.type ?? null,
    architect: r.archetech_name ?? null,
    designerRemark: r.designer_remark ?? null,
    furnitureTypes: unique(
      (r.productMappings ?? []).map((p) => {
        const raw = String(p.productType?.type ?? '');
        return raw.includes('|') ? raw.split('|').pop() : raw;
      }),
    ),
    furnitureStructures: unique(
      (r.leadProductStructureMapping ?? []).map((p) => p.productStructure?.type),
    ),
    salesExecutive: r.assignedTo?.user_name ?? null,
    siteSupervisor: stripRole(
      supervisor?.user?.user_name ?? supervisor?.userMaster?.user_name,
      /\s*[-(]?\s*site[-\s]*supervisor\)?\s*$/i,
    ),
    stageTag: r.statusType?.tag ?? null,
    franchise: r.franchise?.franchise_name ?? null,
    createdAt: r.created_at ?? null,
    note,
    priority: r.priority ?? null,
  };
}

async function fetchPage(source: LeadSource, scope: LeadScope, page: number, search: string) {
  const franchise = scope.franchiseId ? { franchise_id: scope.franchiseId } : {};
  const global_search = search || undefined;

  if (source.kind === 'misc') {
    const { data } = await apiClient.post<{
      count: number;
      miscellaneous?: (Raw & {
        lead?: Raw;
        type?: { name?: string } | null;
        problem_description?: string | null;
      })[];
    }>(`/miscellaneous-master/vendor/${scope.vendorId}/status-leads`, {
      status: source.status,
      user_type: scope.userType,
      user_id: scope.userId,
      page,
      limit: PAGE_SIZE,
      global_search,
      ...(scope.overall ? {} : franchise),
    });
    const items = (data.miscellaneous ?? []).map((m) =>
      fromLead(
        (m.lead ?? m) as Raw,
        [...new Set([m.type?.name, m.problem_description].filter(Boolean))].join(' · ') || null,
        `m-${m.id}`,
      ),
    );
    return { items, count: data.count ?? items.length };
  }

  if (source.kind === 'draft') {
    const { data } = await apiClient.post<{ count: number; data: Raw[] }>(
      `/leads/bookingStage/draft-lead-table-data/vendorId/${scope.vendorId}`,
      {
        userId: scope.userId,
        ...franchise,
        page,
        limit: PAGE_SIZE,
        global_search,
        created_at: 'desc',
        view_type: scope.overall ? 'overall' : 'my',
      },
    );
    const items = (data.data ?? []).map((r) => fromLead(r));
    return { items, count: data.count ?? items.length };
  }

  const body = {
    userId: scope.overall ? undefined : scope.userId,
    ...franchise,
    tag: source.tag,
    page,
    limit: PAGE_SIZE,
    global_search,
    created_at: 'desc',
    ...(source.pendingServices ? { pending_services: true } : {}),
    ...(source.includeComplaintPlaceholders ? { include_complaint_placeholders: true } : {}),
    ...(source.activityStatus ? { activity_status: source.activityStatus } : {}),
  };
  const url = scope.overall
    ? `/leads/bookingStage/vendorId/${scope.vendorId}/vendor-leads-by-tag/all-leads`
    : `/leads/bookingStage/universal-table-data-2/vendorId/${scope.vendorId}`;
  const { data } = await apiClient.post<{ count: number; data: Raw[] }>(url, {
    // universal-table-data-2 expects the full filter set.
    filter_name: '',
    contact: '',
    alt_contact_no: '',
    email: '',
    site_address: '',
    archetech_name: '',
    designer_remark: '',
    furniture_type: [],
    furniture_structure: [],
    site_type: [],
    source: [],
    assign_to: [],
    site_map_link: null,
    ...body,
  });
  const items = (data.data ?? []).map((r) => fromLead(r));
  return { items, count: data.count ?? items.length };
}

export function useModuleLeads(source: LeadSource | null, scope: LeadScope, search: string) {
  return useInfiniteQuery({
    queryKey: ['staff-module-leads', source, scope, search],
    queryFn: ({ pageParam }) => fetchPage(source!, scope, pageParam, search),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return last.items.length === PAGE_SIZE && loaded < last.count ? pages.length + 1 : undefined;
    },
    enabled: !!source && !!scope.vendorId,
    staleTime: 30_000,
  });
}
