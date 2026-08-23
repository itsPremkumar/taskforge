/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "media",
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "rgb(92 92 172)",
          50: "rgb(var(--tf-primary-50))",
          100: "rgb(var(--tf-primary-100))",
          200: "rgb(var(--tf-primary-200))",
          300: "rgb(var(--tf-primary-300))",
          400: "rgb(var(--tf-primary-400))",
          500: "rgb(var(--tf-primary-500))",
          600: "rgb(var(--tf-primary-600))",
          700: "rgb(var(--tf-primary-700))",
          800: "rgb(var(--tf-primary-800))",
          900: "rgb(var(--tf-primary-900))",
        },
        neutral: {
          50: "rgb(var(--tf-neutral-50))",
          100: "rgb(var(--tf-neutral-100))",
          200: "rgb(var(--tf-neutral-200))",
          300: "rgb(var(--tf-neutral-300))",
          400: "rgb(var(--tf-neutral-400))",
          500: "rgb(var(--tf-neutral-500))",
          600: "rgb(var(--tf-neutral-600))",
          700: "rgb(var(--tf-neutral-700))",
          800: "rgb(var(--tf-neutral-800))",
          900: "rgb(var(--tf-neutral-900))",
        },
        success: { DEFAULT: "rgb(var(--tf-success-500))" },
        warning: { DEFAULT: "rgb(var(--tf-warning-500))" },
        error: { DEFAULT: "rgb(var(--tf-error-500))" },
        info: { DEFAULT: "rgb(var(--tf-info-500))" },
      },
      borderRadius: {
        DEFAULT: "var(--tf-border-radius)",
      },
    },
  },
  plugins: [],
};
