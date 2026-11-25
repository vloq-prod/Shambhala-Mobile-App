// Interior photos used on the dashboard: smaller copies (1080px wide) of the
// images in assets/background-imgs, which the welcome screens use full size.

export const dashboardImages = {
  livingDusk: require('@/assets/dashboard-imgs/living-dusk.jpg'),
  lounge: require('@/assets/dashboard-imgs/lounge.jpg'),
  bedroom: require('@/assets/dashboard-imgs/bedroom.jpg'),
  kitchen: require('@/assets/dashboard-imgs/kitchen.jpg'),
  livingBright: require('@/assets/dashboard-imgs/living-bright.jpg'),
} as const;

// Photos that read well under the dark brand overlay.
const projectPhotos = [
  dashboardImages.livingDusk,
  dashboardImages.lounge,
  dashboardImages.bedroom,
  dashboardImages.kitchen,
];

/** A stable photo per project, so each booking's card looks distinct. */
export const projectPhoto = (projectId: number) =>
  projectPhotos[Math.abs(projectId) % projectPhotos.length];
