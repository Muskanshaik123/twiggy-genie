import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        saffron: { DEFAULT: '#FF6B00', light: '#FF8C38', dark: '#CC5500' },
        turmeric: { DEFAULT: '#F59E0B', light: '#FCD34D' },
        spice: '#DC2626',
        cream: '#FFF8F0',
        food: {
          bg: '#1a0a00',
          card: '#2d1500',
          border: '#3d2000',
          muted: '#8B5E3C',
        },
      },
      backgroundImage: {
        'food-gradient': 'linear-gradient(135deg, #FF6B00, #F59E0B)',
      },
    },
  },
  plugins: [],
};

export default config;
