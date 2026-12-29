/** O mínimo do Deno que as funções usam, para o tsc do projeto conferir os tipos. */
export {}

declare global {
  const Deno: {
    env: { get(name: string): string | undefined }
    serve(handler: (req: Request) => Response | Promise<Response>): unknown
  }
}
