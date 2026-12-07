import { defineConfig } from "astro/config"
import starlight from "@astrojs/starlight"
import react from "@astrojs/react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  site: "https://tg-bot-sdk.website",
  vite: {
    plugins: [tailwindcss()],
    // The React renderer imports react-dom/client, which is CommonJS:
    // without pre-bundling the browser gets it raw and the island fails
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime"
      ]
    }
  },
  integrations: [
    // The playground island (packages/playground)
    react(),
    starlight({
      title: "Telegram Bot SDK",
      logo: {
        src: "./src/assets/logo.svg",
        alt: "Telegram Bot SDK"
      },
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/kondaurovDev/tg-bot-sdk"
        }
      ],
      customCss: ["./src/styles/custom.css"],
      editLink: {
        baseUrl: "https://github.com/kondaurovDev/tg-bot-sdk/edit/main/apps/website/"
      },
      lastUpdated: true,
      components: {
        SocialIcons: "./src/components/SocialIcons.astro",
        PageTitle: "./src/components/PageTitle.astro",
        Hero: "./src/components/Hero.astro"
      },
      head: [
        {
          tag: "script",
          attrs: {
            async: true,
            src: "https://www.googletagmanager.com/gtag/js?id=G-1Y8J143871"
          }
        },
        {
          tag: "script",
          content: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-1Y8J143871');`
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image",
            content: "https://tg-bot-sdk.website/og-banner.png"
          }
        },
        {
          tag: "meta",
          attrs: {
            property: "og:type",
            content: "website"
          }
        },
        {
          tag: "meta",
          attrs: {
            property: "og:site_name",
            content: "Telegram Bot SDK"
          }
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:card",
            content: "summary_large_image"
          }
        },
        {
          tag: "meta",
          attrs: {
            name: "theme-color",
            content: "#229ED9"
          }
        },
        {
          tag: "meta",
          attrs: {
            name: "keywords",
            content:
              "telegram bot api, typescript, telegram bot sdk, telegram bot typescript, bot api types, telegram bot client"
          }
        },
        {
          tag: "link",
          attrs: {
            rel: "icon",
            type: "image/x-icon",
            href: "/favicon.ico"
          }
        }
      ],
      favicon: "/favicon.svg",
      sidebar: [
        {
          label: "Getting Started",
          items: [
            { label: "Introduction", slug: "getting-started/introduction" },
            { label: "Quick Start", slug: "getting-started/quick-start" },
            { label: "Migrating to tsgram", slug: "getting-started/migration" }
          ]
        },
        {
          label: "Building Bots",
          items: [
            { label: "Writing Bots", slug: "bot-runner/writing-bots" },
            { label: "Screens", slug: "bot-runner/screens" },
            { label: "Running Bots", slug: "bot-runner/running-bots" },
            { label: "Testing Bots", slug: "bot-runner/testing-bots" },
            { label: "Testing grammY & Telegraf", slug: "bot-runner/testing-other-libraries" },
            { label: "Examples", slug: "bot-runner/examples" }
          ]
        },
        {
          label: "Client and Types",
          items: [
            { label: "Using the Client", slug: "client/usage" },
            { label: "Bot API Types", slug: "api-types/bot-api" },
            { label: "Mini App Types", slug: "api-types/webapp" }
          ]
        },
        {
          label: "Reference",
          items: [
            { label: "Methods", slug: "api" },
            { label: "Types", slug: "api/types" },
            { label: "FAQ", slug: "faq" }
          ]
        },
        {
          label: "Under the Hood",
          items: [{ label: "Code Generator", slug: "api-types/how-it-works" }]
        }
      ]
    })
  ]
})
