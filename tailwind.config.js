/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: '#493630',
        secondary: '#E25827',
        canvas: '#241B17',
        foreground: '#FFFFFF',
      },
      fontFamily: {
        sans: ['Sora-Regular'],
        sora: ['Sora-Regular'],
        'sora-medium': ['Sora-Medium'],
        'sora-semibold': ['Sora-SemiBold'],
        'sora-bold': ['Sora-Bold'],
        madefor: ['Madefor-Regular'],
        'madefor-medium': ['Madefor-Medium'],
        'madefor-semibold': ['Madefor-SemiBold'],
        'madefor-bold': ['Madefor-Bold'],
        'madefor-italic': ['Madefor-Italic'],
      },
    },
  },
  plugins: [],
};
