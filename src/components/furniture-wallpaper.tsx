import Svg, { Defs, G, Path, Pattern, Rect } from 'react-native-svg';

// Crisp 24x24 stroke paths for furniture & interior design items.
export const FURNITURE_ICONS = {
  sofa: 'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0zM4 18v2M20 18v2',
  armchair:
    'M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H7v-2a2 2 0 0 0-4 0zM5 18v2M19 18v2',
  bed: 'M2 4v16M22 8v12M2 15h20M2 11h20M6 11V8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v3M13 11V8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v3',
  table: 'M3 8h18M4 8v11M20 8v11M7 8v3h10V8',
  chair: 'M6 3v9M18 3v9M6 6h12M6 12h12M6 12l-1 9M18 12l1 9M8 12v9M16 12v9',
  wardrobe: 'M4 3h16v18H4zM12 3v18M9 11v2M15 11v2M4 18h16',
  cabinet: 'M3 7h18v10H3zM12 7v10M6 11h3M15 11h3M5 17v3M19 17v3',
  bookshelf: 'M5 3h14v18H5zM5 9h14M5 15h14M8 9V5M11 9V6M15 15v-4M17 15v-3',
  lamp: 'M9 2h6l3 7H6zM12 9v11M8 21h8',
  pendantLight: 'M12 2v5M7 13a5 5 0 0 1 10 0zM10 13a2 2 0 0 0 4 0',
  plant: 'M12 21v-7M12 14c-4 0-6-3-6-7 4 0 6 3 6 7zM12 14c4 0 6-3 6-7-4 0-6 3-6 7M8 17h8l-1 4H9z',
  mirror: 'M12 3a6 8 0 1 0 0 16 6 8 0 0 0 0-16zM9 8l3-3M9 12l5-5M8 21h8',
  stool: 'M7 7h10v3H7zM9 10l-2 11M15 10l2 11M8 16h8',
  desk: 'M3 7h18v2H3zM4 9v11M20 9v11M14 9v7h6M16 12h2',
  nightstand: 'M5 5h14v12H5zM5 11h14M10 8h4M10 14h4M7 17v3M17 17v3',
  rug: 'M4 6h16v12H4zM7 9h10v6H7zM2 8h2M2 12h2M2 16h2M20 8h2M20 12h2M20 16h2',
  modularKitchen:
    'M3 3h6v6H3zM15 3h6v6h-6zM10 3h4v3l2 2H8l2-2zM2 13h20v8H2zM9 13v8M15 13v8M5 16h2M17 16h2M12 13v-2a1 1 0 0 1 2 0',
  kitchenIsland:
    'M2 10h20M3 10v10h18V10M9 10v10M15 10v10M5 13h2M11 13h2M17 13h2M6 8h4M14 8h4',
} as const;

export type FurnitureIconName = keyof typeof FURNITURE_ICONS;

type FurnitureIconProps = {
  name: FurnitureIconName;
  size?: number;
  color?: string;
  opacity?: number;
  strokeWidth?: number;
};

/** Renders a single furniture icon from the shared FURNITURE_ICONS set. */
export function FurnitureIcon({
  name,
  size = 24,
  color = '#493630',
  opacity = 1,
  strokeWidth = 1.5,
}: FurnitureIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={FURNITURE_ICONS[name]}
        stroke={color}
        strokeOpacity={opacity}
        strokeWidth={strokeWidth}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type TileSlot = {
  name: FurnitureIconName;
  cx: number;
  cy: number;
  r: number;
  s: number;
};

// Periodic 200x200 tile with 40 scattered furniture icons:
// mixed sizes (0.72–1.24), varied orientations (-34° to +36°),
// and collision-checked spacing so icons pack tightly without overlapping.
const TILE_SIZE = 200;

const WALLPAPER_SLOTS: TileSlot[] = [
  { name: 'sofa', cx: 18, cy: 115, r: -18, s: 1.24 },
  { name: 'armchair', cx: 75, cy: 5, r: -20, s: 1.24 },
  { name: 'bed', cx: 24, cy: 175, r: -4, s: 1.24 },
  { name: 'table', cx: 171, cy: 100, r: 36, s: 1.24 },
  { name: 'chair', cx: 110, cy: 52, r: -23, s: 1.24 },
  { name: 'wardrobe', cx: 164, cy: 31, r: 32, s: 1.18 },
  { name: 'cabinet', cx: 107, cy: 166, r: -34, s: 1.18 },
  { name: 'bookshelf', cx: 139, cy: 142, r: 6, s: 1.18 },
  { name: 'lamp', cx: 4, cy: 56, r: -16, s: 1.18 },
  { name: 'pendantLight', cx: 177, cy: 191, r: -12, s: 1.18 },
  { name: 'plant', cx: 31, cy: 25, r: -7, s: 1.12 },
  { name: 'mirror', cx: 130, cy: 198, r: 3, s: 1.12 },
  { name: 'stool', cx: 57, cy: 98, r: -8, s: 1.12 },
  { name: 'desk', cx: 61, cy: 129, r: 5, s: 1.12 },
  { name: 'nightstand', cx: 109, cy: 123, r: -32, s: 1.12 },
  { name: 'rug', cx: 112, cy: 86, r: -16, s: 1.05 },
  { name: 'modularKitchen', cx: 192, cy: 159, r: 22, s: 1.05 },
  { name: 'armchair', cx: 61, cy: 66, r: -23, s: 1.05 },
  { name: 'kitchenIsland', cx: 170, cy: 136, r: 28, s: 1.05 },
  { name: 'table', cx: 57, cy: 175, r: -13, s: 1.05 },
  { name: 'chair', cx: 79, cy: 148, r: -4, s: 0.96 },
  { name: 'wardrobe', cx: 66, cy: 38, r: -6, s: 0.96 },
  { name: 'cabinet', cx: 153, cy: 168, r: -19, s: 0.96 },
  { name: 'bookshelf', cx: 27, cy: 79, r: -18, s: 0.96 },
  { name: 'lamp', cx: 85, cy: 97, r: 4, s: 0.96 },
  { name: 'pendantLight', cx: 141, cy: 80, r: -5, s: 0.88 },
  { name: 'plant', cx: 101, cy: 22, r: -11, s: 0.88 },
  { name: 'mirror', cx: 12, cy: 1, r: -12, s: 0.88 },
  { name: 'stool', cx: 40, cy: 199, r: 5, s: 0.88 },
  { name: 'desk', cx: 130, cy: 26, r: -15, s: 0.88 },
  { name: 'nightstand', cx: 41, cy: 147, r: 21, s: 0.8 },
  { name: 'rug', cx: 40, cy: 50, r: -2, s: 0.8 },
  { name: 'modularKitchen', cx: 200, cy: 28, r: 13, s: 0.8 },
  { name: 'armchair', cx: 139, cy: 109, r: -20, s: 0.8 },
  { name: 'kitchenIsland', cx: 174, cy: 65, r: -27, s: 0.8 },
  { name: 'table', cx: 15, cy: 145, r: -9, s: 0.72 },
  { name: 'chair', cx: 149, cy: 58, r: 20, s: 0.72 },
  { name: 'wardrobe', cx: 90, cy: 74, r: -7, s: 0.72 },
  { name: 'cabinet', cx: 0, cy: 88, r: 16, s: 0.72 },
  { name: 'bookshelf', cx: 104, cy: 198, r: 14, s: 0.72 },
];

// Duplicate edge-crossing slots on opposite tile edges so repeating tiles stay seamless.
const EDGE_MARGIN = 22;
const TILED_SLOTS = WALLPAPER_SLOTS.flatMap((slot) => {
  const xs = [slot.cx];
  const ys = [slot.cy];
  if (slot.cx < EDGE_MARGIN) xs.push(slot.cx + TILE_SIZE);
  if (slot.cx > TILE_SIZE - EDGE_MARGIN) xs.push(slot.cx - TILE_SIZE);
  if (slot.cy < EDGE_MARGIN) ys.push(slot.cy + TILE_SIZE);
  if (slot.cy > TILE_SIZE - EDGE_MARGIN) ys.push(slot.cy - TILE_SIZE);
  return xs.flatMap((cx) => ys.map((cy) => ({ ...slot, cx, cy })));
});

type FurnitureWallpaperProps = {
  color?: string;
  opacity?: number;
  strokeWidth?: number;
};

/** Densely tiled furniture-icon background wallpaper for chat screens. */
export function FurnitureWallpaper({
  color = '#493630',
  opacity = 0.085,
  strokeWidth = 1.45,
}: FurnitureWallpaperProps) {
  return (
    <Svg
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      width="100%"
      height="100%"
    >
      <Defs>
        <Pattern id="furniture-doodle" patternUnits="userSpaceOnUse" width={TILE_SIZE} height={TILE_SIZE}>
          {TILED_SLOTS.map((slot, index) => (
            <G
              key={index}
              transform={`translate(${slot.cx} ${slot.cy}) rotate(${slot.r}) scale(${slot.s}) translate(-12 -12)`}
            >
              <Path
                d={FURNITURE_ICONS[slot.name]}
                stroke={color}
                strokeOpacity={opacity}
                strokeWidth={strokeWidth}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          ))}
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#furniture-doodle)" />
    </Svg>
  );
}
