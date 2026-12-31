import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  StatusBar,
  Text,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { FlatList, Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';

export interface ViewerImage {
  uri: string;
  name?: string;
  caption?: string;
  headers?: Record<string, string>;
  kind?: 'image' | 'video';
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export interface UniversalImageViewerProps {
  visible: boolean;
  images: (ViewerImage | string)[];
  initialIndex?: number;
  onClose: () => void;
  allowDownload?: boolean;
  allowShare?: boolean;
}

const ICONS = {
  close: 'M18 6 6 18M6 6l12 12',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  retry: 'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6',
  chevronLeft: 'm15 18-6-6 6-6',
  chevronRight: 'm9 18 6-6-6-6',
} as const;

function SvgIcon({ d, size = 20, color = '#FFFFFF' }: { d: string; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const normalizeImage = (item: ViewerImage | string): ViewerImage =>
  typeof item === 'string' ? { uri: item } : item;

const safeExtFromUri = (uri: string, name?: string) => {
  const source = (name || uri).split('?')[0].split('#')[0];
  const ext = source.split('.').pop()?.toLowerCase();
  if (ext && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return ext;
  return 'jpg';
};

function ZoomableSlide({
  item,
  width,
  height,
  isActive,
  onZoomChange,
  onSingleTap,
}: {
  item: ViewerImage;
  width: number;
  height: number;
  isActive: boolean;
  onZoomChange: (zoomed: boolean) => void;
  onSingleTap?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  useEffect(() => {
    if (!isActive) {
      scale.value = 1;
      savedScale.value = 1;
      translateX.value = 0;
      translateY.value = 0;
      savedX.value = 0;
      savedY.value = 0;
      setZoomed(false);
    }
  }, [isActive, scale, savedScale, translateX, translateY, savedX, savedY]);

  const notifyZoom = useCallback(
    (nextScale: number) => {
      const nextZoomed = nextScale > 1.02;
      setZoomed(nextZoomed);
      onZoomChange(nextZoomed);
    },
    [onZoomChange],
  );

  const clampTranslate = (val: number, max: number) => {
    'worklet';
    return Math.min(Math.max(val, -max), max);
  };

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      const next = Math.min(Math.max(savedScale.value * e.scale, 1), 4);
      scale.value = next;
    })
    .onEnd(() => {
      if (scale.value <= 1.05) {
        scale.value = withTiming(1, { duration: 180 });
        savedScale.value = 1;
        translateX.value = withTiming(0, { duration: 180 });
        translateY.value = withTiming(0, { duration: 180 });
        savedX.value = 0;
        savedY.value = 0;
        runOnJS(notifyZoom)(1);
      } else {
        savedScale.value = scale.value;
        const maxX = ((scale.value - 1) * width) / 2;
        const maxY = ((scale.value - 1) * height) / 2;
        translateX.value = withTiming(clampTranslate(translateX.value, maxX), { duration: 120 });
        translateY.value = withTiming(clampTranslate(translateY.value, maxY), { duration: 120 });
        savedX.value = clampTranslate(translateX.value, maxX);
        savedY.value = clampTranslate(translateY.value, maxY);
        runOnJS(notifyZoom)(scale.value);
      }
    });

  const panGesture = Gesture.Pan()
    .enabled(zoomed)
    .minPointers(1)
    .maxPointers(2)
    .onUpdate((e) => {
      if (scale.value <= 1.02) return;
      const maxX = ((scale.value - 1) * width) / 2;
      const maxY = ((scale.value - 1) * height) / 2;
      translateX.value = clampTranslate(savedX.value + e.translationX, maxX);
      translateY.value = clampTranslate(savedY.value + e.translationY, maxY);
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.05) {
        scale.value = withTiming(1, { duration: 200 });
        savedScale.value = 1;
        translateX.value = withTiming(0, { duration: 200 });
        translateY.value = withTiming(0, { duration: 200 });
        savedX.value = 0;
        savedY.value = 0;
        runOnJS(notifyZoom)(1);
      } else {
        scale.value = withTiming(2.5, { duration: 200 });
        savedScale.value = 2.5;
        runOnJS(notifyZoom)(2.5);
      }
    });

  const singleTapGesture = Gesture.Tap()
    .numberOfTaps(1)
    .onEnd((_e, success) => {
      if (success && onSingleTap) {
        runOnJS(onSingleTap)();
      }
    });

  const taps = Gesture.Exclusive(doubleTapGesture, singleTapGesture);
  const composed = Gesture.Simultaneous(taps, pinchGesture, panGesture);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <View style={{ width, height }} className="items-center justify-center overflow-hidden bg-black">
      <GestureDetector gesture={composed}>
        <Animated.View style={[{ width, height }, animatedStyle]} className="items-center justify-center">
          <Image
            key={`${item.uri}-${retryKey}`}
            source={{ uri: item.uri, headers: item.headers }}
            contentFit="contain"
            cachePolicy={retryKey > 0 ? 'none' : 'memory-disk'}
            style={{ width, height }}
            onLoadStart={() => {
              setLoading(true);
              setFailed(false);
            }}
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
          />
        </Animated.View>
      </GestureDetector>

      {loading && !failed ? (
        <View className="pointer-events-none absolute inset-0 items-center justify-center">
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      ) : null}

      {failed ? (
        <View className="absolute inset-0 items-center justify-center gap-3 px-6">
          <Text className="text-center font-madefor text-[14px] text-white/80">
            Couldn’t load this image.
          </Text>
          <Pressable
            onPress={() => {
              setFailed(false);
              setLoading(true);
              setRetryKey((k) => k + 1);
            }}
            accessibilityRole="button"
            className="flex-row items-center gap-2 rounded-full bg-white/15 px-4 py-2 active:opacity-70"
          >
            <SvgIcon d={ICONS.retry} size={16} />
            <Text className="font-madefor-semibold text-[13px] text-white">Retry</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function UniversalImageViewer({
  visible,
  images,
  initialIndex = 0,
  onClose,
  allowDownload = false,
  allowShare = false,
}: UniversalImageViewerProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = Dimensions.get('window');
  const normalized = useMemo(() => images.map(normalizeImage), [images]);
  const safeInitial = Math.min(Math.max(initialIndex, 0), Math.max(normalized.length - 1, 0));

  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | null>(null);
  const listRef = useRef<FlatList<ViewerImage>>(null);

  useEffect(() => {
    if (visible) {
      setCurrentIndex(safeInitial);
      setScrollEnabled(true);
      setShowArrows(true);
      requestAnimationFrame(() => {
        if (normalized.length > 0) {
          listRef.current?.scrollToIndex({ index: safeInitial, animated: false });
        }
      });
    }
  }, [visible, safeInitial, normalized.length]);

  const currentImage = normalized[currentIndex];

  const resolveLocalFile = useCallback(async (img: ViewerImage): Promise<File> => {
    if (img.uri.startsWith('file://')) {
      return new File(img.uri);
    }
    const ext = safeExtFromUri(img.uri, img.name);
    const target = new File(Paths.cache, `viewer-${Date.now()}.${ext}`);
    return File.downloadFileAsync(img.uri, target, img.headers ? { headers: img.headers } : undefined);
  }, []);

  const handleShare = useCallback(async () => {
    if (!currentImage || busyAction) return;
    setBusyAction('share');
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing unavailable', 'Sharing is not supported on this device.');
        return;
      }
      const local = await resolveLocalFile(currentImage);
      await Sharing.shareAsync(local.uri, {
        dialogTitle: currentImage.name ?? 'Share image',
      });
    } catch {
      Alert.alert('Couldn’t share image', 'Please try again in a moment.');
    } finally {
      setBusyAction(null);
    }
  }, [currentImage, busyAction, resolveLocalFile]);

  const handleDownload = useCallback(async () => {
    if (!currentImage || busyAction) return;
    setBusyAction('download');
    try {
      const ext = safeExtFromUri(currentImage.uri, currentImage.name);
      const fileName = currentImage.name?.trim() || `furnix-image-${Date.now()}.${ext}`;
      const dest = new File(Paths.document, fileName);
      if (currentImage.uri.startsWith('file://')) {
        const src = new File(currentImage.uri);
        src.copy(dest);
      } else {
        await File.downloadFileAsync(
          currentImage.uri,
          dest,
          currentImage.headers ? { headers: currentImage.headers } : undefined,
        );
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dest.uri, { dialogTitle: 'Save image' });
      } else {
        Alert.alert('Saved', `Saved ${fileName} to app documents.`);
      }
    } catch {
      Alert.alert('Download failed', 'Couldn’t save this image. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }, [currentImage, busyAction]);

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / width);
      if (next >= 0 && next < normalized.length) {
        setCurrentIndex(next);
        setScrollEnabled(true);
      }
    },
    [width, normalized.length],
  );

  const goToIndex = useCallback(
    (next: number) => {
      if (next < 0 || next >= normalized.length) return;
      setCurrentIndex(next);
      setScrollEnabled(true);
      listRef.current?.scrollToIndex({ index: next, animated: true });
    },
    [normalized.length],
  );

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<ViewerImage>) =>
      item.kind === 'video' ? (
        <View style={{ width, height, backgroundColor: '#000000', justifyContent: 'center' }}>
          {index === currentIndex ? (
            <WebView
              originWhitelist={['*']}
              source={{
                html: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" /><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;}video{width:100%;max-height:100%;object-fit:contain;outline:none;}</style></head><body><video controls autoplay playsinline src="${escapeHtml(item.uri)}"></video></body></html>`,
              }}
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction={false}
              style={{ flex: 1, backgroundColor: '#000000' }}
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color="#FFFFFF" />
            </View>
          )}
        </View>
      ) : (
        <ZoomableSlide
          item={item}
          width={width}
          height={height}
          isActive={index === currentIndex}
          onZoomChange={(zoomed) => setScrollEnabled(!zoomed)}
          onSingleTap={() => setShowArrows((prev) => !prev)}
        />
      ),
    [width, height, currentIndex],
  );

  return (
    <Modal
      visible={visible && normalized.length > 0}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <StatusBar barStyle="light-content" />
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000000' }}>
        <FlatList
          ref={listRef}
          data={normalized}
          horizontal
          pagingEnabled
          initialScrollIndex={safeInitial}
          scrollEnabled={scrollEnabled && normalized.length > 1}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item, idx) => `${item.uri}-${idx}`}
          renderItem={renderItem}
          onMomentumScrollEnd={onMomentumScrollEnd}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
        />

        {/* Compact top bar */}
        <View
          className="absolute left-0 right-0 flex-row items-center justify-between px-4 pb-3"
          style={{
            paddingTop: insets.top + 8,
            backgroundColor: 'rgba(0,0,0,0.45)',
          }}
        >
          <View className="flex-1 flex-row items-center gap-3 pr-3">
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close viewer"
              hitSlop={8}
              className="h-10 w-10 items-center justify-center rounded-full bg-white/15 active:opacity-70"
            >
              <SvgIcon d={ICONS.close} size={20} />
            </Pressable>
            <View className="flex-1">
              {normalized.length > 1 ? (
                <Text className="font-sora-semibold text-[14px] text-white">
                  {`${currentIndex + 1} / ${normalized.length}`}
                </Text>
              ) : null}
              {currentImage?.name ? (
                <Text numberOfLines={1} className="font-madefor text-[12px] text-white/75">
                  {currentImage.name}
                </Text>
              ) : null}
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {allowShare ? (
              <Pressable
                onPress={handleShare}
                disabled={busyAction !== null}
                accessibilityRole="button"
                accessibilityLabel="Share image"
                hitSlop={8}
                className="h-10 w-10 items-center justify-center rounded-full bg-white/15 active:opacity-70"
              >
                {busyAction === 'share' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <SvgIcon d={ICONS.share} size={18} />
                )}
              </Pressable>
            ) : null}
            {allowDownload ? (
              <Pressable
                onPress={handleDownload}
                disabled={busyAction !== null}
                accessibilityRole="button"
                accessibilityLabel="Download image"
                hitSlop={8}
                className="h-10 w-10 items-center justify-center rounded-full bg-white/15 active:opacity-70"
              >
                {busyAction === 'download' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <SvgIcon d={ICONS.download} size={18} />
                )}
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Left / right swipe arrow indicators */}
        {showArrows && scrollEnabled && normalized.length > 1 && currentIndex > 0 ? (
          <Pressable
            onPress={() => goToIndex(currentIndex - 1)}
            accessibilityRole="button"
            accessibilityLabel="Previous image"
            hitSlop={10}
            className="absolute left-3 h-10 w-10 items-center justify-center rounded-full active:opacity-70"
            style={{ top: '50%', marginTop: -20, backgroundColor: 'rgba(0,0,0,0.48)' }}
          >
            <SvgIcon d={ICONS.chevronLeft} size={22} />
          </Pressable>
        ) : null}

        {showArrows &&
        scrollEnabled &&
        normalized.length > 1 &&
        currentIndex < normalized.length - 1 ? (
          <Pressable
            onPress={() => goToIndex(currentIndex + 1)}
            accessibilityRole="button"
            accessibilityLabel="Next image"
            hitSlop={10}
            className="absolute right-3 h-10 w-10 items-center justify-center rounded-full active:opacity-70"
            style={{ top: '50%', marginTop: -20, backgroundColor: 'rgba(0,0,0,0.48)' }}
          >
            <SvgIcon d={ICONS.chevronRight} size={22} />
          </Pressable>
        ) : null}

        {/* Optional caption */}
        {currentImage?.caption ? (
          <View
            className="absolute bottom-0 left-0 right-0 px-5 pt-3"
            style={{
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            <Text className="text-center font-madefor text-[14px] leading-[20px] text-white">
              {currentImage.caption}
            </Text>
          </View>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}
