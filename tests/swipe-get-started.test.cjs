const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Exercise the actual gesture callbacks without a native simulator or animation clock.
const code = ts.transpileModule(fs.readFileSync('src/components/swipe-get-started.tsx', 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;
function setup() {
  let gesture,
    focus,
    navigations = 0;
  const values = [];
  const jsx = (type, props) => ({ type, props });
  const animations = {
    __esModule: true,
    default: { View: 'AnimatedView' },
    cancelAnimation() {},
    useSharedValue(value) {
      const shared = {
        get: () => value,
        set: (next) => {
          value = next;
        },
      };
      values.push(shared);
      return shared;
    },
    useAnimatedStyle: (fn) => fn(),
    withSpring: (value) => value,
    withTiming(value, config, complete) {
      complete?.(true);
      return value;
    },
  };
  const mocks = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { useCallback: (fn) => fn },
    'expo-router': {
      useFocusEffect: (fn) => {
        focus = fn;
        fn();
      },
    },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable' },
    'react-native-gesture-handler': {
      GestureDetector: 'Detector',
      usePanGesture: (config) => {
        gesture = config;
        return config;
      },
    },
    'react-native-reanimated': animations,
    'react-native-worklets': { scheduleOnRN: (fn) => fn() },
    'react-native-svg': { __esModule: true, default: 'Svg', Path: 'Path' },
  };
  const module = { exports: {} };
  new Function('require', 'exports', code)((name) => {
    assert.ok(name in mocks, `Unexpected import: ${name}`);
    return mocks[name];
  }, module.exports);
  const view = module.exports.SwipeGetStarted({ onComplete: () => navigations++ });
  view.props.onLayout({ nativeEvent: { layout: { width: 344 } } });
  return {
    gesture,
    view,
    focus: () => focus(),
    values,
    get navigations() {
      return navigations;
    },
  };
}

test('short and canceled drags return to the start without navigating', () => {
  for (const [translationX, canceled] of [
    [120, false],
    [280, true],
  ]) {
    const s = setup();
    s.gesture.onBegin();
    s.gesture.onUpdate({ translationX });
    s.gesture.onFinalize({ canceled });
    assert.equal(s.values[0].get(), 0);
    assert.equal(s.navigations, 0);
  }
});
test('a completed right swipe snaps to the end and navigates only once', () => {
  const s = setup();
  s.gesture.onBegin();
  s.gesture.onUpdate({ translationX: 250 });
  s.gesture.onFinalize({ canceled: false });
  s.gesture.onFinalize({ canceled: false });
  s.view.props.onPress();
  assert.equal(s.values[0].get(), 280);
  assert.equal(s.navigations, 1);
});
test('dragging stays inside the track, and returning to welcome resets the control', () => {
  const s = setup();
  s.gesture.onBegin();
  s.gesture.onUpdate({ translationX: -200 });
  assert.equal(s.values[0].get(), 0);
  s.gesture.onUpdate({ translationX: 1000 });
  assert.equal(s.values[0].get(), 280);
  s.gesture.onFinalize({ canceled: false });
  s.focus();
  assert.equal(s.values[0].get(), 0);
  s.view.props.onPress();
  assert.equal(s.navigations, 2);
});
test('tap and accessibility activation use the same completion animation', () => {
  const s = setup();
  s.view.props.onAccessibilityTap();
  s.view.props.onPress();
  assert.equal(s.values[0].get(), 280);
  assert.equal(s.navigations, 1);
});
