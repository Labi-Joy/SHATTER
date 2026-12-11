import { forward } from '../../server/pimlico.ts'

/** Gas sponsorship proxy. PIMLICO_API_KEY is a secret set in the Netlify project, never bundled. */
export default async (req: Request) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'bad request' }, { status: 400 })
  }
  return forward(body, process.env.PIMLICO_API_KEY, new URL(req.url).searchParams.get('chain') ?? undefined)
}

export const config = { path: '/api/pimlico' }
