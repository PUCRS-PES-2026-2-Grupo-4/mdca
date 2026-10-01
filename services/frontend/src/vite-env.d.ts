interface ImportMetaEnv {
  /** `'1'` liga o mock server (`src/mocks`). Vem de `npm run dev:mock` ou de `VITE_API_MOCK=1`. */
  readonly VITE_API_MOCK: string
  /** URL base da API. Sem ela, o cliente usa `/api` (o proxy do Vite, em desenvolvimento). */
  readonly VITE_API_URL?: string
}
