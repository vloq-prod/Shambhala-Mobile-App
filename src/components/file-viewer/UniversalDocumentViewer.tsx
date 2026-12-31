import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  Text,
  TurboModuleRegistry,
  useColorScheme,
  View,
} from 'react-native';
import Pdf from 'react-native-pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';

import { colors } from '@/constants/theme';

export interface ViewerDocument {
  name: string;
  url: string;
  mimeType?: string;
  size?: number | string;
  headers?: Record<string, string>;
  /** Optional secure backend-converted PDF URL for Office documents. */
  convertedPdfUrl?: string;
}

export interface UniversalDocumentViewerProps {
  visible: boolean;
  file: ViewerDocument | null;
  onClose: () => void;
  allowDownload?: boolean;
  allowShare?: boolean;
}

// react-native-pdf needs react-native-blob-util's native module. A dev build
// made before they were added doesn't have it: show PDFs in WebKit on iOS and
// fall back to Save/Share on Android instead of crashing.
const HAS_NATIVE_PDF = TurboModuleRegistry.get('ReactNativeBlobUtil') != null;

type DocKind = 'pdf' | 'doc' | 'xls' | 'ppt' | 'csv' | 'txt' | 'rtf' | 'video' | 'unsupported';

const ICONS = {
  close: 'M18 6 6 18M6 6l12 12',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  retry: 'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
} as const;

function SvgIcon({ d, size = 20, color }: { d: string; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const getExtension = (name: string, url: string) => {
  const fromName = name.split('?')[0].split('.').pop()?.toLowerCase();
  if (fromName && fromName !== name.toLowerCase()) return fromName;
  const fromUrl = url.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase();
  return fromUrl ?? '';
};

const detectKind = (file: ViewerDocument): DocKind => {
  const mime = (file.mimeType ?? '').toLowerCase();
  const ext = getExtension(file.name, file.url);

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('video/') || ['mp4', 'mov', 'm4v', 'webm', 'mkv', '3gp'].includes(ext)) return 'video';
  if (mime.includes('csv') || ext === 'csv') return 'csv';
  if (mime === 'text/plain' || ext === 'txt') return 'txt';
  if (mime.includes('rtf') || ext === 'rtf') return 'rtf';
  if (mime.includes('word') || ext === 'doc' || ext === 'docx') return 'doc';
  if (mime.includes('excel') || mime.includes('spreadsheet') || ext === 'xls' || ext === 'xlsx') return 'xls';
  if (mime.includes('powerpoint') || mime.includes('presentation') || ext === 'ppt' || ext === 'pptx') return 'ppt';
  return 'unsupported';
};

const formatBytes = (size?: number | string | null) => {
  if (typeof size === 'string' && size.trim()) return size;
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return null;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const escapeHtml = (str: string) =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const parseCsvRows = (raw: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (ch === '"' && inQuotes && next === '"') {
      cell += '"';
      i += 1;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      row.push(cell);
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
};

const stripRtfToText = (rtf: string) =>
  rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\{\\\*?[^{}]*\}/g, '')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '')
    .trim();

const buildHtmlDocument = (bodyHtml: string, dark: boolean) => `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=4.0, user-scalable=yes" />
  <style>
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.55;
      background: ${dark ? '#171210' : '#FAF6F2'};
      color: ${dark ? '#F5EFEA' : '#241B17'};
      word-wrap: break-word;
    }
    pre {
      margin: 0;
      white-space: pre-wrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      line-height: 1.55;
    }
    .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    table { border-collapse: collapse; width: 100%; font-size: 13px; }
    th, td {
      border: 1px solid ${dark ? '#332823' : '#E5DCD6'};
      padding: 8px 10px;
      text-align: left;
      white-space: nowrap;
    }
    th {
      background: ${dark ? '#251D19' : '#EFE7E0'};
      font-weight: 600;
      position: sticky;
      top: 0;
    }
    tr:nth-child(even) td { background: ${dark ? '#1D1613' : '#F4EEE9'}; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>
`;

export function UniversalDocumentViewer({
  visible,
  file,
  onClose,
  allowDownload = false,
  allowShare = false,
}: UniversalDocumentViewerProps) {
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';

  const palette = useMemo(
    () => ({
      bg: dark ? '#171210' : colors.background,
      card: dark ? '#241C18' : '#FFFFFF',
      text: dark ? '#F5EFEA' : colors.primary,
      muted: dark ? '#B8ABA3' : '#7A6862',
      border: dark ? 'rgba(255,255,255,0.1)' : 'rgba(36,27,23,0.1)',
      badgeBg: dark ? '#332722' : '#EFE7E0',
    }),
    [dark],
  );

  const kind = useMemo(() => (file ? detectKind(file) : 'unsupported'), [file]);
  const effectiveKind: DocKind = useMemo(() => {
    if (file?.convertedPdfUrl && (kind === 'doc' || kind === 'xls' || kind === 'ppt')) return 'pdf';
    return kind;
  }, [file?.convertedPdfUrl, kind]);

  const [localUri, setLocalUri] = useState<string | null>(null);
  const [textHtml, setTextHtml] = useState<string | null>(null);
  const [detectedSize, setDetectedSize] = useState<number | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pageInfo, setPageInfo] = useState<{ page: number; total: number } | null>(null);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const downloadTaskRef = useRef<FileSystem.DownloadResumable | null>(null);
  const tempFileRef = useRef<string | null>(null);

  const cleanupTempFile = useCallback(async () => {
    const uri = tempFileRef.current;
    tempFileRef.current = null;
    if (uri && FileSystem.cacheDirectory && uri.startsWith(FileSystem.cacheDirectory)) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!visible || !file) {
      downloadTaskRef.current?.cancelAsync().catch(() => undefined);
      downloadTaskRef.current = null;
      void cleanupTempFile();
      setLocalUri(null);
      setTextHtml(null);
      setDetectedSize(null);
      setProgress(0);
      setErrorText(null);
      setPageInfo(null);
      return;
    }

    let cancelled = false;
    const sourceUrl =
      file.convertedPdfUrl && (kind === 'doc' || kind === 'xls' || kind === 'ppt')
        ? file.convertedPdfUrl
        : file.url;

    const load = async () => {
      setLoading(true);
      setErrorText(null);
      setProgress(0);
      setTextHtml(null);
      setPageInfo(null);

      try {
        if (effectiveKind === 'video') {
          if (!cancelled) {
            setLocalUri(sourceUrl);
            setLoading(false);
          }
          return;
        }

        let resolvedUri = sourceUrl;
        if (!sourceUrl.startsWith('file://') && !sourceUrl.startsWith('content://')) {
          const ext = effectiveKind === 'pdf' ? 'pdf' : getExtension(file.name, sourceUrl) || 'bin';
          const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const dest = `${FileSystem.cacheDirectory}${safeName}`;
          tempFileRef.current = dest;

          const resumable = FileSystem.createDownloadResumable(
            sourceUrl,
            dest,
            file.headers ? { headers: file.headers } : {},
            (p) => {
              if (!cancelled && p.totalBytesExpectedToWrite > 0) {
                setProgress(Math.round((p.totalBytesWritten / p.totalBytesExpectedToWrite) * 100));
              }
            },
          );
          downloadTaskRef.current = resumable;
          const result = await resumable.downloadAsync();
          downloadTaskRef.current = null;
          if (cancelled) return;
          if (!result || (result.status && result.status >= 400)) {
            throw new Error(`HTTP ${result?.status ?? 'error'}`);
          }
          resolvedUri = result.uri;
        }

        const info = await FileSystem.getInfoAsync(resolvedUri);
        if (!cancelled && info.exists && 'size' in info && typeof info.size === 'number') {
          setDetectedSize(info.size);
        }

        if (effectiveKind === 'txt' || effectiveKind === 'csv' || (effectiveKind === 'rtf' && Platform.OS === 'android')) {
          const raw = await FileSystem.readAsStringAsync(resolvedUri, { encoding: FileSystem.EncodingType.UTF8 });
          if (cancelled) return;
          if (effectiveKind === 'csv') {
            const rows = parseCsvRows(raw);
            const [head, ...rest] = rows;
            const tableHtml = head
              ? `<div class="table-wrap"><table><thead><tr>${head
                  .map((c) => `<th>${escapeHtml(c)}</th>`)
                  .join('')}</tr></thead><tbody>${rest
                  .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
                  .join('')}</tbody></table></div>`
              : '<pre>(Empty CSV file)</pre>';
            setTextHtml(buildHtmlDocument(tableHtml, dark));
          } else {
            const text = effectiveKind === 'rtf' ? stripRtfToText(raw) : raw;
            setTextHtml(buildHtmlDocument(`<pre>${escapeHtml(text || '(Empty file)')}</pre>`, dark));
          }
        }

        if (!cancelled) {
          setLocalUri(resolvedUri);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setLoading(false);
          setErrorText('Couldn’t load this document. Check your connection and try again.');
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
      downloadTaskRef.current?.cancelAsync().catch(() => undefined);
      downloadTaskRef.current = null;
    };
  }, [visible, file, kind, effectiveKind, dark, retryCount, cleanupTempFile]);

  const handleShare = useCallback(async () => {
    if (!localUri || !file || busyAction) return;
    setBusyAction('share');
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing unavailable', 'Sharing is not supported on this device.');
        return;
      }
      await Sharing.shareAsync(localUri, {
        mimeType: file.mimeType,
        dialogTitle: file.name,
      });
    } catch {
      Alert.alert('Couldn’t share document', 'Please try again in a moment.');
    } finally {
      setBusyAction(null);
    }
  }, [localUri, file, busyAction]);

  const handleDownload = useCallback(async () => {
    if (!localUri || !file || busyAction) return;
    setBusyAction('download');
    try {
      const safeName = file.name.replace(/[/\\]/g, '_');
      const target = `${FileSystem.documentDirectory}${safeName}`;
      await FileSystem.copyAsync({ from: localUri, to: target });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(target, {
          mimeType: file.mimeType,
          dialogTitle: `Save ${file.name}`,
        });
      } else {
        Alert.alert('Saved', `Saved ${safeName} to app documents.`);
      }
    } catch {
      Alert.alert('Download failed', 'Couldn’t save this document. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }, [localUri, file, busyAction]);

  const extLabel = file ? (getExtension(file.name, file.url) || effectiveKind).toUpperCase() : '';
  const sizeLabel = formatBytes(file?.size ?? detectedSize);
  const canRenderOfficeOnDevice =
    Platform.OS === 'ios' && (effectiveKind === 'doc' || effectiveKind === 'xls' || effectiveKind === 'ppt');
  const isUnsupportedPreview =
    effectiveKind === 'unsupported' ||
    (effectiveKind === 'pdf' && !HAS_NATIVE_PDF && Platform.OS !== 'ios') ||
    ((effectiveKind === 'doc' || effectiveKind === 'xls' || effectiveKind === 'ppt') && !canRenderOfficeOnDevice);

  return (
    <Modal
      visible={visible && Boolean(file)}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <View className="flex-1" style={{ backgroundColor: palette.bg }}>
        {/* Compact Header */}
        <View
          className="flex-row items-center justify-between border-b px-4 pb-3"
          style={{
            paddingTop: insets.top + 8,
            borderBottomColor: palette.border,
            backgroundColor: palette.bg,
          }}
        >
          <View className="flex-1 flex-row items-center gap-3 pr-2">
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close document"
              hitSlop={8}
              className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
              style={{ backgroundColor: palette.badgeBg }}
            >
              <SvgIcon d={ICONS.close} size={18} color={palette.text} />
            </Pressable>
            <View className="flex-1">
              <Text numberOfLines={1} className="font-sora-semibold text-[15px]" style={{ color: palette.text }}>
                {file?.name ?? 'Document'}
              </Text>
              <View className="mt-0.5 flex-row items-center gap-2">
                {extLabel ? (
                  <View className="rounded px-1.5 py-[1px]" style={{ backgroundColor: palette.badgeBg }}>
                    <Text className="font-madefor-semibold text-[10px]" style={{ color: palette.text }}>
                      {extLabel}
                    </Text>
                  </View>
                ) : null}
                {sizeLabel ? (
                  <Text className="font-madefor text-[12px]" style={{ color: palette.muted }}>
                    {sizeLabel}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {allowShare && localUri && !localUri.startsWith('http') ? (
              <Pressable
                onPress={handleShare}
                disabled={busyAction !== null}
                accessibilityRole="button"
                accessibilityLabel="Share document"
                hitSlop={8}
                className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
                style={{ backgroundColor: palette.badgeBg }}
              >
                {busyAction === 'share' ? (
                  <ActivityIndicator size="small" color={palette.text} />
                ) : (
                  <SvgIcon d={ICONS.share} size={17} color={palette.text} />
                )}
              </Pressable>
            ) : null}
            {allowDownload && localUri && !localUri.startsWith('http') ? (
              <Pressable
                onPress={handleDownload}
                disabled={busyAction !== null}
                accessibilityRole="button"
                accessibilityLabel="Download document"
                hitSlop={8}
                className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
                style={{ backgroundColor: palette.badgeBg }}
              >
                {busyAction === 'download' ? (
                  <ActivityIndicator size="small" color={palette.text} />
                ) : (
                  <SvgIcon d={ICONS.download} size={17} color={palette.text} />
                )}
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Body */}
        {/* PDFs scroll edge to edge (under the home indicator); other content keeps the inset. */}
        <View
          className="flex-1"
          style={{ paddingBottom: effectiveKind === 'pdf' && !loading && !errorText ? 0 : insets.bottom }}
        >
          {loading ? (
            <View className="flex-1 items-center justify-center gap-3 px-6">
              <ActivityIndicator size="large" color={colors.secondary} />
              <Text className="font-madefor text-[14px]" style={{ color: palette.muted }}>
                {progress > 0 ? `Loading document… ${progress}%` : 'Loading document…'}
              </Text>
            </View>
          ) : errorText ? (
            <View className="flex-1 items-center justify-center gap-3 px-8">
              <Text className="text-center font-madefor text-[14px] leading-[20px]" style={{ color: palette.muted }}>
                {errorText}
              </Text>
              <Pressable
                onPress={() => setRetryCount((c) => c + 1)}
                accessibilityRole="button"
                className="flex-row items-center gap-2 rounded-full px-5 py-2.5 active:opacity-70"
                style={{ backgroundColor: colors.primary }}
              >
                <SvgIcon d={ICONS.retry} size={16} color="#FFFFFF" />
                <Text className="font-madefor-semibold text-[13px] text-white">Retry</Text>
              </Pressable>
            </View>
          ) : !localUri ? null : isUnsupportedPreview ? (
            <View className="flex-1 items-center justify-center px-8">
              <View
                className="mb-4 h-14 w-14 items-center justify-center rounded-2xl"
                style={{ backgroundColor: palette.badgeBg }}
              >
                <SvgIcon d={ICONS.doc} size={26} color={palette.text} />
              </View>
              <Text className="text-center font-sora-semibold text-[16px]" style={{ color: palette.text }}>
                In-app preview unavailable for {extLabel}
              </Text>
              <Text
                className="mt-2 text-center font-madefor text-[13px] leading-[20px]"
                style={{ color: palette.muted }}
              >
                {kind === 'doc' || kind === 'xls' || kind === 'ppt'
                  ? 'Office documents require server-side PDF conversion for Android in-app preview. You can save or share this file to open it in an installed app.'
                  : 'This file format cannot be previewed directly. You can save or share it instead.'}
              </Text>
              <View className="mt-5 flex-row items-center gap-3">
                {allowShare ? (
                  <Pressable
                    onPress={handleShare}
                    className="rounded-full px-5 py-2.5 active:opacity-70"
                    style={{ backgroundColor: colors.primary }}
                  >
                    <Text className="font-madefor-semibold text-[13px] text-white">Share / Open</Text>
                  </Pressable>
                ) : null}
                {allowDownload ? (
                  <Pressable
                    onPress={handleDownload}
                    className="rounded-full border px-5 py-2.5 active:opacity-70"
                    style={{ borderColor: palette.border }}
                  >
                    <Text className="font-madefor-semibold text-[13px]" style={{ color: palette.text }}>
                      Save file
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : effectiveKind === 'video' ? (
            <WebView
              originWhitelist={['*']}
              source={{
                html: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" /><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;}video{width:100%;max-height:100%;object-fit:contain;outline:none;}</style></head><body><video controls autoplay playsinline src="${escapeHtml(localUri)}"></video></body></html>`,
              }}
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction={false}
              style={{ flex: 1, backgroundColor: '#000000' }}
            />
          ) : effectiveKind === 'pdf' && HAS_NATIVE_PDF ? (
            <View className="flex-1">
              <Pdf
                source={{ uri: localUri, cache: true }}
                style={{ flex: 1, backgroundColor: palette.bg }}
                enablePaging={false}
                minScale={1.0}
                maxScale={4.0}
                spacing={8}
                onLoadComplete={(total) => setPageInfo({ page: 1, total })}
                onPageChanged={(page, total) => setPageInfo({ page, total })}
                onError={() => setErrorText('Unable to render this PDF document.')}
              />
              {pageInfo && pageInfo.total > 0 ? (
                <View
                  className="pointer-events-none absolute self-center rounded-full px-3.5 py-1.5"
                  style={{
                    bottom: Math.max(insets.bottom, 12) + 12,
                    backgroundColor: 'rgba(36,27,23,0.8)',
                  }}
                >
                  <Text className="font-madefor-semibold text-[12px] text-white">
                    {`Page ${pageInfo.page} of ${pageInfo.total}`}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : textHtml ? (
            <WebView
              originWhitelist={['*']}
              source={{ html: textHtml }}
              style={{ flex: 1, backgroundColor: palette.bg }}
              scalesPageToFit
              showsVerticalScrollIndicator
              showsHorizontalScrollIndicator
            />
          ) : (
            <WebView
              originWhitelist={['*']}
              source={{ uri: localUri }}
              allowingReadAccessToURL={localUri}
              allowFileAccess
              style={{ flex: 1, backgroundColor: palette.bg }}
              scalesPageToFit
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
