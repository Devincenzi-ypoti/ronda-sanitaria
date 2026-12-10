// Supabase Edge Function: ler-brinco
// Recebe a foto do brinco (JPEG em base64), confere se quem pediu é da equipe (logado e ativo),
// manda a foto para a IA da Anthropic e devolve o número do brinco amarelo e da caravana vermelha.
// A chave da IA fica só aqui no servidor (segredo ANTHROPIC_API_KEY), nunca no celular.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MODELO = Deno.env.get('MODELO_IA') ?? 'claude-sonnet-5-5';
const PROMPT = `Foto da orelha de um bovino em confinamento. Pode aparecer:
1) BRINCO AMARELO redondo (tipo botão), o principal: números impressos EM VOLTA do círculo, às vezes com letras. Exemplos: "SIAP 00150 9800", "00166 2434", "00005 9067".
2) CARAVANA VERMELHA (placa grande): uma letra pequena em cima (ex.: "M") e um número grande de 3 a 5 algarismos (ex.: "1587").
Leia com muito cuidado, algarismo por algarismo. Siga a volta do círculo do brinco amarelo no sentido de leitura do texto.
Se um algarismo não der para ler, coloque "?" no lugar dele. Nunca invente números.
Responda SOMENTE com este JSON, sem nenhum outro texto:
{"brinco": "algarismos do brinco amarelo como impressos, com os espaços (ou null)",
 "brinco_texto": "todo o texto do brinco amarelo, com letras (ou null)",
 "caravana": "só o número grande da caravana vermelha, sem a letra (ou null)",
 "caravana_letra": "letra da caravana (ou null)",
 "confianca_brinco": "alta|media|baixa",
 "confianca_caravana": "alta|media|baixa",
 "obs": "observação curta, se houver"}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST' }, 405);

  // 1) só equipe logada e ativa
  const auth = req.headers.get('Authorization') ?? '';
  const pub = (() => {
    try { return JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default; } catch { return undefined; }
  })() ?? Deno.env.get('SUPABASE_ANON_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, pub!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!u?.user) return json({ erro: 'Faça login de novo' }, 401);
  const { data: perfil } = await sb.from('perfis').select('ativo').eq('id', u.user.id).maybeSingle();
  if (!perfil?.ativo) return json({ erro: 'Usuário sem acesso' }, 403);

  // 2) foto
  let imagem = '';
  try { imagem = String((await req.json()).imagem ?? ''); } catch { /* corpo inválido */ }
  imagem = imagem.replace(/^data:image\/\w+;base64,/, '');
  if (!imagem || imagem.length > 7_000_000) return json({ erro: 'Foto ausente ou grande demais' }, 400);

  const chave = Deno.env.get('ANTHROPIC_API_KEY');
  if (!chave) return json({ erro: 'IA não configurada no servidor (falta ANTHROPIC_API_KEY)' }, 500);

  // 3) IA
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODELO,
      max_tokens: 400,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagem } },
        { type: 'text', text: PROMPT },
      ] }],
    }),
  });
  if (!r.ok) return json({ erro: 'A IA não respondeu', detalhe: (await r.text()).slice(0, 300) }, 502);
  const resp = await r.json();
  const texto = (resp.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  const m = texto.match(/\{[\s\S]*\}/);
  try {
    const dados = JSON.parse(m ? m[0] : texto);
    return json({ ok: true, modelo: MODELO, ...dados });
  } catch {
    return json({ erro: 'Resposta da IA sem formato', texto: texto.slice(0, 300) }, 502);
  }
});
