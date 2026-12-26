/// <reference types="vite/client" />

declare module '*.JSON?raw' {
  const content: string;
  export default content;
}

declare const __APP_VERSION__: string;
