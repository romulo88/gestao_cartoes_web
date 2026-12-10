/**
 * Sessão no navegador - mesmo controle do Commander/condomínio, com "Manter conectado" (este
 * sistema é de uso pessoal; pedido do Romulo em 21/11/2026):
 *
 * - Login NORMAL: tudo em `sessionStorage`. Fechar o navegador/aba encerra a sessão, e 15 min
 *   sem uso também (ver `use-renovacao-sessao.ts`).
 * - "MANTER CONECTADO": tudo em `localStorage` + um token de APARELHO (30 dias desde o último
 *   uso, registrado no servidor). Quando o token de acesso de 15 min vence, o app troca o de
 *   aparelho por um novo sem pedir senha. Fechar o navegador não desloga; "Sair" desconecta o
 *   aparelho também no servidor.
 *
 * O modo é decidido pela presença de `CHAVE_APARELHO` no `localStorage`.
 * Prefixo próprio nas chaves: o storage é por ORIGEM, não por caminho.
 */
export type Sessao = {
  /** Token emitido no LOGIN - fica ESTÁVEL durante a sessão, de propósito: as telas usam a
   * sessão como dependência de efeito (`[sessao]`), e trocar o objeto a cada renovação
   * recarregaria tudo a cada poucos minutos. O token que vai ao servidor é outro (renovado,
   * `CHAVE_TOKEN`); `chamar` em `api.ts` resolve o certo sozinho. */
  token: string;
  usuarioId: number;
  nome: string;
  email: string;
  /** Menu Administração (sessões gravadas antes de existir o campo: ausente = não). A API
   * confere no banco; isto só decide se o menu aparece. */
  admin?: boolean;
};

/** Token de aparelho ("Manter conectado") + id do aparelho no servidor. */
export type Aparelho = { token: string; id: number };

const CHAVE = "cartoes:sessao";
// Token que vai de fato ao servidor + quando, NO RELÓGIO DESTE NAVEGADOR, foi obtido. Medir o
// prazo pelo relógio local (e não pelo `exp` do JWT) evita derrubar todo mundo num aparelho
// com a hora errada.
const CHAVE_TOKEN = "cartoes:token";
const CHAVE_APARELHO = "cartoes:aparelho";
// Prazo do plano ({ acessoAte: "2026-12-23" | null }). Fora da `Sessao` (que é estável) porque
// muda quando o admin libera +1 ano: é regravado a cada resposta de sessão (login, renovação).
const CHAVE_ACESSO = "cartoes:acesso";

/** Quanto o servidor aceita o token de acesso sem renovação - espelha `jwt.expiracao-ms` do
 * `application.yml` (15 minutos de INATIVIDADE). */
export const VALIDADE_TOKEN_MS = 15 * 60_000;

type TokenGuardado = { token: string; obtidoEm: number };

function lerJson<T>(storage: Storage, chave: string): T | null {
  try {
    const bruto = storage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : null;
  } catch {
    return null;
  }
}

/** Aparelho com "Manter conectado" (null = login normal). */
export function aparelhoAtual(): Aparelho | null {
  if (typeof window === "undefined") return null;
  return lerJson<Aparelho>(localStorage, CHAVE_APARELHO);
}

/** Onde a sessão mora agora: `localStorage` com "Manter conectado", senão `sessionStorage`. */
function armazem(): Storage {
  return aparelhoAtual() ? localStorage : sessionStorage;
}

function gravarTokenGuardado(token: string) {
  try {
    armazem().setItem(CHAVE_TOKEN, JSON.stringify({ token, obtidoEm: Date.now() } satisfies TokenGuardado));
  } catch {
    /* sem persistência - a próxima chamada usa `sessao.token`, que é o do login */
  }
}

/** Token para mandar ao servidor agora: o último renovado, ou `padrao` (o do login). */
export function tokenAtual(padrao: string): string {
  return lerJson<TokenGuardado>(armazem(), CHAVE_TOKEN)?.token ?? padrao;
}

/** Guarda o token renovado SEM mexer na `Sessao` (e sem notificar ninguém): a identidade da
 * sessão fica igual, só o que vai ao servidor muda. */
export function guardarTokenRenovado(token: string) {
  gravarTokenGuardado(token);
}

const ouvintesAcesso = new Set<() => void>();

/** Último dia com acesso (null = sem prazo), da última resposta de sessão do servidor. */
export function guardarAcessoAte(acessoAte: string | null) {
  try {
    armazem().setItem(CHAVE_ACESSO, JSON.stringify({ acessoAte }));
  } catch {
    /* sem persistência - o topo só não mostra o prazo */
  }
  for (const l of ouvintesAcesso) l();
}

/** `undefined` = ainda não sabe (sessão de antes deste campo: aparece na próxima renovação). */
export function lerAcessoAte(): string | null | undefined {
  const guardado = lerJson<{ acessoAte: string | null }>(armazem(), CHAVE_ACESSO);
  return guardado ? guardado.acessoAte : undefined;
}

export function assinarAcesso(ouvinte: () => void): () => void {
  ouvintesAcesso.add(ouvinte);
  return () => {
    ouvintesAcesso.delete(ouvinte);
  };
}

/** Há quanto tempo (relógio local) o token atual foi obtido - null sem sessão. */
export function idadeDoTokenAtualMs(): number | null {
  const guardado = lerJson<TokenGuardado>(armazem(), CHAVE_TOKEN);
  return guardado ? Date.now() - guardado.obtidoEm : null;
}

let legadoLimpo = false;

/** Até 21/11/2026 a sessão ficava em `localStorage` com token de 7 dias, sem token de
 * aparelho - apaga o que sobrou desse formato (uma vez por carregamento). Com "Manter
 * conectado" a sessão mora lá de propósito, então só limpa sem `CHAVE_APARELHO`. */
function limparSessaoLegada() {
  if (legadoLimpo) return;
  legadoLimpo = true;
  try {
    if (!localStorage.getItem(CHAVE_APARELHO)) {
      localStorage.removeItem(CHAVE);
      localStorage.removeItem(CHAVE_TOKEN);
    }
  } catch {
    /* sem acesso ao localStorage - nada a limpar */
  }
}

// Roda assim que o módulo carrega no navegador (a tela de login inclusive, que não lê a sessão).
if (typeof window !== "undefined") limparSessaoLegada();

// `useSyncExternalStore` exige a MESMA referência enquanto nada mudou.
let ultimoBruto: string | null | undefined;
let ultimoParseado: Sessao | null = null;

function ler(): Sessao | null {
  limparSessaoLegada();
  let bruto: string | null;
  try {
    bruto = armazem().getItem(CHAVE);
  } catch {
    bruto = null;
  }
  if (bruto === ultimoBruto) return ultimoParseado;
  ultimoBruto = bruto;
  try {
    ultimoParseado = bruto ? (JSON.parse(bruto) as Sessao) : null;
  } catch {
    ultimoParseado = null;
  }
  return ultimoParseado;
}

const listeners = new Set<() => void>();
function notificar() {
  for (const l of listeners) l();
}

/** Mudanças nesta aba vêm de `salvarSessao`/`limparSessao`. Com "Manter conectado" (que usa
 * `localStorage`), sair numa aba também derruba as outras - via evento `storage`. */
export function assinarSessao(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHAVE || e.key === CHAVE_APARELHO || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getSessaoSnapshot(): Sessao | null {
  return ler();
}

/** No servidor não existe storage - sempre "sem sessão" até hidratar no navegador. */
export function getSessaoServerSnapshot(): Sessao | null {
  return null;
}

function apagarTudo() {
  for (const s of [sessionStorage, localStorage]) {
    try {
      s.removeItem(CHAVE);
      s.removeItem(CHAVE_TOKEN);
      s.removeItem(CHAVE_APARELHO);
      s.removeItem(CHAVE_ACESSO);
    } catch {
      /* nada a limpar */
    }
  }
}

/** Login/cadastro. Com `aparelho` ("Manter conectado") a sessão vai para o `localStorage`. */
export function salvarSessao(sessao: Sessao, aparelho?: Aparelho | null) {
  apagarTudo();
  if (aparelho) localStorage.setItem(CHAVE_APARELHO, JSON.stringify(aparelho));
  armazem().setItem(CHAVE, JSON.stringify(sessao));
  gravarTokenGuardado(sessao.token);
  notificar();
}

/** Este aparelho foi desconectado no servidor (pela lista de aparelhos ou troca de senha):
 * a sessão continua, mas volta ao modo normal (sessionStorage, 15 min de inatividade). */
export function deixarDeManterConectado() {
  const sessao = getSessaoSnapshot();
  const token = lerJson<TokenGuardado>(armazem(), CHAVE_TOKEN);
  const acesso = lerAcessoAte();
  apagarTudo();
  if (sessao) {
    sessionStorage.setItem(CHAVE, JSON.stringify(sessao));
    if (token) sessionStorage.setItem(CHAVE_TOKEN, JSON.stringify(token));
    if (acesso !== undefined) sessionStorage.setItem(CHAVE_ACESSO, JSON.stringify({ acessoAte: acesso }));
  }
  notificar();
}

export function limparSessao() {
  apagarTudo();
  notificar();
}
