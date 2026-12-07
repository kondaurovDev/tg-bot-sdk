// The package ships as source to the website's Vite, which resolves these:
// `?raw` imports a file as a string (the examples, the SDK's .d.ts for Monaco)
declare module "*?raw" {
  const content: string
  export default content
}

// `import.meta.glob` with `?raw`: every matching file as a string, by path
interface ImportMeta {
  glob<T>(
    pattern: string,
    options: { query: "?raw"; import: "default"; eager: true }
  ): Record<string, T>
}
