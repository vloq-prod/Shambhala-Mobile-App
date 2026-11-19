import type { UseQueryResult } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import type { PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { cardShadow, Chip, Icon, StageProgress } from '@/components/project-ui';
import { colors } from '@/constants/theme';
import {
  type BookingConfirmation,
  formatINR,
  instanceStatusLabels,
  type ProjectInstance,
  type ProjectTrackerData,
  stageLabel,
  type TrackerDocument,
} from '@/lib/projects-api';

const success = '#15803D';

const trackerIcons = {
  check: 'M20 6 9 17l-5-5',
  external: 'M7 17 17 7M8 7h9v9',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
} as const;

const formatDate = (value: string | null) => (value ? format(parseISO(value), 'd MMM yyyy') : null);

/** Client project tracker for one item: current stage, then a timeline of milestones. */
export function ProjectTracker({
  instance,
  tracker,
}: {
  instance: ProjectInstance;
  tracker: UseQueryResult<ProjectTrackerData>;
}) {
  return (
    <View>
      <CurrentStageCard instance={instance} />

      <Text className="mb-4 mt-8 font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/50">
        Project timeline
      </Text>

      {tracker.isPending ? (
        <ActivityIndicator style={{ paddingTop: 24 }} color={colors.secondary} />
      ) : tracker.isError ? (
        <View className="items-center pt-4">
          <Text className="font-madefor text-[14px] text-primary/70">
            Couldn’t load your project timeline.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void tracker.refetch()}
            className="mt-3 min-h-11 justify-center rounded-full border border-primary/20 px-5 active:opacity-70"
          >
            <Text className="font-madefor-medium text-[14px] text-primary">Try again</Text>
          </Pressable>
        </View>
      ) : (
        <Timeline booking={tracker.data.booking} />
      )}
    </View>
  );
}

function CurrentStageCard({ instance }: { instance: ProjectInstance }) {
  const status = instance.status === 'open' ? null : instanceStatusLabels[instance.status];

  return (
    <View style={cardShadow} className="rounded-[24px] border border-primary/10 bg-white p-5">
      <View className="flex-row items-center justify-between">
        <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/50">
          Current stage
        </Text>
        {status ? <Chip label={status} tone="warning" /> : null}
      </View>
      <Text className="mt-2 font-sora-semibold text-[22px] tracking-[-0.5px] text-primary">
        {stageLabel(instance.stage) ?? 'Getting started'}
      </Text>
      <StageProgress stage={instance.stage} className="mt-4" />
    </View>
  );
}

function Timeline({ booking }: { booking: BookingConfirmation | null }) {
  if (!booking) {
    return (
      <Milestone
        state="upcoming"
        title="Booking confirmation"
        caption="We’ll update this as soon as your booking is confirmed."
        last
      />
    );
  }

  return (
    <View>
      <Milestone
        state="done"
        title="Booking confirmed"
        caption={formatDate(booking.confirmed_at) ?? undefined}
      >
        <BookingSummary booking={booking} />
        {booking.documents.length > 0 ? <BookingDocuments documents={booking.documents} /> : null}
      </Milestone>
      <Milestone
        state="upcoming"
        title="What’s next"
        caption="Upcoming milestones and their expected dates will appear here as your project moves ahead."
        last
      />
    </View>
  );
}

/** One step on the timeline: a node and connecting line on the left, details on the right. */
function Milestone({
  state,
  title,
  caption,
  last = false,
  children,
}: PropsWithChildren<{
  state: 'done' | 'current' | 'upcoming';
  title: string;
  caption?: string;
  last?: boolean;
}>) {
  const done = state === 'done';

  return (
    <View className="flex-row" accessibilityLabel={`${title}${done ? ', completed' : ''}`}>
      <View className="w-7 items-center">
        {done ? (
          <View
            className="h-7 w-7 items-center justify-center rounded-full"
            style={{ backgroundColor: success }}
          >
            <Icon d={trackerIcons.check} color="#FFFFFF" size={15} />
          </View>
        ) : state === 'current' ? (
          <View className="h-7 w-7 items-center justify-center rounded-full border-2 border-secondary bg-white">
            <View className="h-2.5 w-2.5 rounded-full bg-secondary" />
          </View>
        ) : (
          <View className="h-7 w-7 items-center justify-center">
            <View className="h-3.5 w-3.5 rounded-full border-2 border-primary/25 bg-white" />
          </View>
        )}
        {last ? null : (
          <View
            className="my-1 w-0.5 flex-1 rounded-full"
            style={{ backgroundColor: done ? `${success}55` : 'rgba(73,54,48,0.12)' }}
          />
        )}
      </View>

      <View className={`ml-3.5 flex-1 ${last ? '' : 'pb-7'}`}>
        <Text
          className={`font-sora-semibold text-[16px] leading-7 ${done ? 'text-primary' : 'text-primary/60'}`}
        >
          {title}
        </Text>
        {caption ? (
          <Text className="font-madefor text-[13px] leading-5 text-primary/55">{caption}</Text>
        ) : null}
        {children ? <View className="mt-3 gap-3">{children}</View> : null}
      </View>
    </View>
  );
}

function BookingSummary({ booking }: { booking: BookingConfirmation }) {
  const mrp = booking.mrp_value;
  const total = booking.total_booking_value;
  const savings = mrp !== null && total !== null && mrp > total ? mrp - total : 0;
  const advanceDate = formatDate(booking.advance_received_at);

  return (
    <View style={cardShadow} className="rounded-[20px] border border-primary/10 bg-white p-4">
      <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/50">
        Booking summary
      </Text>

      <View className="mt-3 flex-row items-center justify-between">
        <Text className="font-madefor text-[14px] text-primary/70">MRP value</Text>
        <Text
          className="font-madefor-medium text-[14px] text-primary/60"
          style={savings > 0 ? { textDecorationLine: 'line-through' } : undefined}
        >
          {mrp !== null ? formatINR(mrp) : '—'}
        </Text>
      </View>

      <View className="mt-2.5 flex-row items-center justify-between">
        <Text className="font-madefor-semibold text-[14px] text-primary">Total booking value</Text>
        <Text className="font-sora-semibold text-[17px] text-primary">
          {total !== null ? formatINR(total) : '—'}
        </Text>
      </View>

      {savings > 0 && mrp ? (
        <View
          className="mt-2.5 self-end rounded-full px-3 py-1"
          style={{ backgroundColor: '#DCFCE7' }}
        >
          <Text className="font-madefor-semibold text-[12px]" style={{ color: success }}>
            {`You save ${formatINR(savings)} (${Math.round((savings / mrp) * 100)}%)`}
          </Text>
        </View>
      ) : null}

      <View className="my-4 h-px bg-primary/10" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text className="font-madefor-semibold text-[14px] text-primary">
            Booking advance received
          </Text>
          {advanceDate ? (
            <Text className="mt-0.5 font-madefor text-[12px] text-primary/55">
              {`Received on ${advanceDate}`}
            </Text>
          ) : null}
        </View>
        <Text className="font-sora-semibold text-[17px]" style={{ color: success }}>
          {booking.advance_received !== null ? formatINR(booking.advance_received) : '—'}
        </Text>
      </View>
    </View>
  );
}

function BookingDocuments({ documents }: { documents: TrackerDocument[] }) {
  return (
    <View style={cardShadow} className="rounded-[20px] border border-primary/10 bg-white px-4 pt-4">
      <Text className="font-madefor-medium text-[12px] uppercase tracking-[1px] text-primary/50">
        Booking documents
      </Text>
      <Text className="mt-0.5 font-madefor text-[12px] text-primary/50">Quotations & designs</Text>
      <View className="mt-2">
        {documents.map((doc, index) => (
          <DocumentRow key={doc.id} document={doc} divider={index > 0} />
        ))}
      </View>
    </View>
  );
}

const kindLabels: Record<TrackerDocument['kind'], string> = {
  pdf: 'PDF',
  image: 'Image',
  video: 'Video',
  other: 'File',
};

function DocumentRow({ document, divider }: { document: TrackerDocument; divider: boolean }) {
  const open = () => {
    WebBrowser.openBrowserAsync(document.url, { toolbarColor: colors.background }).catch(() => {
      // Nothing to recover; the row stays tappable.
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${document.name}`}
      onPress={open}
      className={`min-h-16 flex-row items-center gap-3 py-3 active:opacity-60 ${divider ? 'border-t border-primary/5' : ''}`}
    >
      <DocumentThumb document={document} />
      <View className="flex-1">
        <Text numberOfLines={1} className="font-madefor-medium text-[14px] text-primary">
          {document.name}
        </Text>
        <Text className="mt-0.5 font-madefor text-[12px] text-primary/50">
          {`${kindLabels[document.kind]} · ${formatDate(document.uploaded_at)}`}
        </Text>
      </View>
      <Icon d={trackerIcons.external} color="rgba(73,54,48,0.45)" size={18} />
    </Pressable>
  );
}

function DocumentThumb({ document }: { document: TrackerDocument }) {
  if (document.kind === 'image') {
    return (
      <Image
        source={{ uri: document.url }}
        contentFit="cover"
        transition={150}
        accessible={false}
        style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(73,54,48,0.06)' }}
      />
    );
  }

  return (
    <View
      className={`h-11 w-11 items-center justify-center rounded-xl ${document.kind === 'pdf' ? 'bg-red-500/10' : 'bg-secondary/10'}`}
    >
      {document.kind === 'pdf' ? (
        <Text className="font-sora-bold text-[11px] text-red-600">PDF</Text>
      ) : (
        <Icon d={trackerIcons.file} color={colors.secondary} size={20} />
      )}
    </View>
  );
}
