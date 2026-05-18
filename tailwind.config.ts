// tailwind.config.ts
import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ["'DM Serif Display'", 'Georgia', 'serif'],
        sans: ["'DM Sans'", 'system-ui', 'sans-serif'],
      },
      colors: {
        gold: { DEFAULT: '#C9A84C', light: '#E8C97A' },
        ink: { DEFAULT: '#0B0D12', 2: '#101318', 3: '#161A22', 4: '#1C2130' },
        card: { DEFAULT: '#14171F', 2: '#1A1E28', 3: '#1F2535' },
      },
    },
  },
  plugins: [],
}

export default config
