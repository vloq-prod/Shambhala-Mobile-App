import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { tabScrollProps, useTabScreenPadding } from '@/components/floating-tab-bar';
import { ProjectTracker } from '@/components/project-tracker';
import { Chip, cardShadow, Icon, icons, StageProgress } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import {
  type ClientProject,
  instanceStatusLabels,
  type ProjectInstance,
  projectTitle,
  stageLabel,
  useProjectInstances,
  useProjectTracker,
} from '@/lib/projects-api';

type QueryState = {
  isPending: boolean;
  isError: boolean;
  isRefetching: boolean;
  refetch: () => unknown;
};

/** Page shell shared by the Project tab screens: title block, list and its states. */
export function ProjectListScreen<T>({
  header,
  query,
  data,
  renderItem,
  keyOf,
  emptyText,
}: {
  header: ReactElement;
  query: QueryState;
  data: T[] | undefined;
  renderItem: (item: T) => ReactElement;
  keyOf: (item: T) => string;
  emptyText: string;
}) {
  const padding = useTabScreenPadding();

  return (
    <View className="flex-1 bg-white">
      <FlashList
        {...tabScrollProps}
        data={data ?? []}
        keyExtractor={keyOf}
        renderItem={({ item }) => <View className="pb-3">{renderItem(item)}</View>}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View className="items-center pt-16">
            {query.isPending ? (
              <ActivityIndicator color={colors.secondary} />
            ) : query.isError ? (
              <>
                <Text className="font-madefor text-[15px] text-primary/70">
                  Couldn’t load your projects.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void query.refetch()}
                  className="mt-4 min-h-11 justify-center rounded-full border border-primary/20 px-5 active:opacity-70"
                >
                  <Text className="font-madefor-medium text-[14px] text-primary">Try again</Text>
                </Pressable>
              </>
            ) : (
              <Text className="font-madefor text-[15px] text-primary/60">{emptyText}</Text>
            )}
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.secondary}
          />
        }
        contentContainerStyle={{
          ...padding,
          paddingHorizontal: 24,
        }}
      />
    </View>
  );
}

export function ScreenTitle({
  title,
  subtitle,
  onBack,
  compact = false,
}: {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  /** Smaller type for long titles such as product type names. */
  compact?: boolean;
}) {
  return (
    <View className="mb-6">
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to projects"
          onPress={onBack}
          hitSlop={8}
          className="-ml-2 mb-3 h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        >
          <Icon d={icons.chevronLeft} color={colors.primary} size={24} />
        </Pressable>
      ) : null}
      <Text
        accessibilityRole="header"
        className={`font-sora-semibold text-primary ${compact ? 'text-[20px] leading-[26px] tracking-[-0.5px]' : 'text-[28px] leading-[36px] tracking-[-1px]'}`}
      >
        {title}
        <Text className="text-secondary">.</Text>
      </Text>
      {subtitle ? (
        <Text
          className={`mt-1 font-madefor text-primary/60 ${compact ? 'text-[12px]' : 'text-[14px]'}`}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text className="mb-3 font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/50">
      {children}
    </Text>
  );
}

export function ProjectCard({ project, onPress }: { project: ClientProject; onPress: () => void }) {
  const stage = stageLabel(project.stage);
  const count = project.instance_count;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows the items in this project"
      onPress={onPress}
      className="rounded-[20px] border border-primary/10 bg-primary/5 p-4 active:opacity-70"
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-secondary">
            {project.lead_code}
          </Text>
          <Text className="mt-1 font-sora-semibold text-[17px] text-primary">
            {projectTitle(project)}
          </Text>
          {project.site_address ? (
            <Text
              numberOfLines={2}
              className="mt-1 font-madefor text-[13px] leading-5 text-primary/60"
            >
              {project.site_address}
            </Text>
          ) : null}
        </View>
        <Icon d={icons.chevronRight} color="rgba(73,54,48,0.4)" />
      </View>
      <View className="mt-3 flex-row flex-wrap items-center gap-2">
        {stage ? <Chip label={stage} tone="accent" /> : null}
        <Chip label={`${count} ${count === 1 ? 'item' : 'items'}`} />
      </View>
    </Pressable>
  );
}

export function InstanceCard({
  instance,
  showProductType,
  onPress,
}: {
  instance: ProjectInstance;
  showProductType: boolean;
  onPress: () => void;
}) {
  const status = instance.status === 'open' ? null : instanceStatusLabels[instance.status];
  const structure = showProductType
    ? `${instance.product_type.type} · ${instance.product_structure.type}`
    : instance.product_structure.type;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the tracker for this item"
      onPress={onPress}
      style={cardShadow}
      className="rounded-[22px] border border-primary/10 bg-white p-4 active:opacity-80"
    >
      <View className="flex-row items-center gap-3.5">
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-secondary/10">
          <Icon d={icons.armchair} color={colors.secondary} size={22} />
        </View>
        <View className="flex-1">
          <Text numberOfLines={1} className="font-sora-semibold text-[16px] text-primary">
            {instance.title}
          </Text>
          <Text numberOfLines={1} className="mt-0.5 font-madefor text-[13px] text-primary/60">
            {structure}
          </Text>
        </View>
        {status ? <Chip label={status} tone="warning" /> : null}
        <Icon d={icons.chevronRight} color="rgba(73,54,48,0.4)" />
      </View>
      <StageProgress stage={instance.stage} className="mt-4 border-t border-primary/5 pt-4" />
    </Pressable>
  );
}

/** Scrollable page for a single item's tracker, with pull-to-refresh. */
export function TrackerScreen({
  header,
  leadId,
  instance,
  query,
}: {
  header: ReactElement;
  leadId: number | undefined;
  instance: ProjectInstance | undefined;
  query: QueryState;
}) {
  const padding = useTabScreenPadding();
  const tracker = useProjectTracker(leadId, instance?.id);

  return (
    <View className="flex-1 bg-white">
      <ScrollView
        {...tabScrollProps}
        contentContainerStyle={{ ...padding, paddingHorizontal: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching || tracker.isRefetching}
            onRefresh={() => {
              void query.refetch();
              void tracker.refetch();
            }}
            tintColor={colors.secondary}
          />
        }
      >
        {header}
        {instance ? (
          <ProjectTracker instance={instance} tracker={tracker} />
        ) : query.isPending ? (
          <ActivityIndicator style={{ paddingTop: 64 }} color={colors.secondary} />
        ) : (
          <Text className="pt-16 text-center font-madefor text-[15px] text-primary/60">
            {query.isError ? 'Couldn’t load this item.' : 'This item is no longer available.'}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

/**
 * A project's items: one item goes straight to its tracker, several are listed as cards.
 */
export function ProjectItems({
  project,
  leadId,
  onBack,
}: {
  project: ClientProject | undefined;
  leadId: number | undefined;
  onBack?: () => void;
}) {
  const instances = useProjectInstances(leadId);
  const items = instances.data;
  const title = (
    <ScreenTitle
      compact
      title={projectTitle(project)}
      subtitle={project?.lead_code}
      onBack={onBack}
    />
  );

  if (items?.length === 1) {
    return <TrackerScreen header={title} leadId={leadId} instance={items[0]} query={instances} />;
  }

  return (
    <ProjectListScreen
      header={
        <>
          {title}
          {items?.length ? <SectionLabel>{`${items.length} items`}</SectionLabel> : null}
        </>
      }
      query={instances}
      data={items}
      keyOf={(instance) => String(instance.id)}
      renderItem={(instance) => (
        <InstanceCard
          instance={instance}
          showProductType={(project?.product_types.length ?? 0) > 1}
          onPress={() =>
            router.push({
              pathname: '/project/item/[instanceId]',
              params: { instanceId: String(instance.id), leadId: String(leadId) },
            })
          }
        />
      )}
      emptyText="No items have been added to this project yet."
    />
  );
}
