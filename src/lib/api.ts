// Client da API (Spring Boot). Mesma origem do site: o Next faz proxy de /api/* para o
// backend (ver next.config.ts).
import { BASE_PATH } from "./base-path";
import { aparelhoAtual, getSessaoSnapshot, guardarAcessoAte, guardarTokenRenovado, limparSessao, tokenAtual } from "./session";

// Com `basePath`, o proxy /api/* fica sob o prefixo (/minhasfinancas/api/*).
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? BASE_PATH;

// ---------- Tipos (espelham os DTOs do backend) ----------

/** `tokenAparelho`/`aparelhoId`: só no login com "Manter conectado". */
export type SessaoResponse = {
  token: string;
  usuarioId: number;
  nome: string;
  email: string;
  tokenAparelho: string | null;
  aparelhoId: number | null;
  /** Mostra o menu Administração (a API confere de novo no banco). */
  admin: boolean;
  /** Último dia com acesso; null = sem prazo. */
  acessoAte: string | null;
  /** Passou do prazo: vai para a tela de renovação (/renovar). */
  acessoVencido: boolean;
};

export type AparelhoConectado = { id: number; descricao: string; conectadoEm: string; ultimoUso: string; expiraEm: string };

export type Ref = { id: number | null; nome: string; cor: string };

export type Cartao = {
  id: number;
  nome: string;
  bandeira: string | null;
  finalCartao: string | null;
  diaFechamento: number;
  diaVencimento: number;
  limite: number | null;
  cor: string;
  ativo: boolean;
  /** De quem é (ex.: "Esposa"); null = do próprio usuário. */
  titular: string | null;
  /** Conta de onde a fatura costuma sair (null = conta padrão). */
  contaPagamentoId: number | null;
};
export type CartaoRequest = Omit<Cartao, "id">;

export type TipoCategoria = "DESPESA" | "RECEITA";
export type Categoria = { id: number; nome: string; cor: string; limiteMensal: number | null; tipo: TipoCategoria };
/** `tipo` só vale na criação. */
export type CategoriaRequest = { nome: string; cor: string; limiteMensal: number | null; tipo?: TipoCategoria };

export type Parcela = { numero: number; valor: number; competencia: string };

export type Compra = {
  id: number;
  cartao: Ref;
  categoria: Ref | null;
  descricao: string;
  valorTotal: number;
  qtdParcelas: number;
  valorParcela: number;
  dataCompra: string;
  primeiraFatura: string;
  ultimaFatura: string;
  parcelasRestantes: number;
  observacao: string | null;
  /** Despesa fixa: aparece no Orçamento em "Fixas no cartão". */
  fixa: boolean;
  /** Recorrência que gerou a compra (null = lançada à mão). */
  recorrenciaId: number | null;
  parcelas: Parcela[];
};

export type Periodicidade = "MENSAL" | "ANUAL";

export type Recorrencia = {
  id: number;
  cartao: Ref;
  categoria: Ref | null;
  descricao: string;
  valor: number;
  qtdParcelas: number;
  periodicidade: Periodicidade;
  diaCobranca: number;
  proximaCobranca: string;
  proximaFatura: string;
  dataFim: string | null;
  ativa: boolean;
  /** Data de fim já passou: não gera mais nada. */
  encerrada: boolean;
  /** Custo por mês (anual / 12). */
  valorMensal: number;
  observacao: string | null;
  /** Despesa fixa: aparece no Orçamento em "Fixas no cartão". */
  fixa: boolean;
};

export type RecorrenciaRequest = {
  cartaoId: number;
  categoriaId: number | null;
  descricao: string;
  valor: number;
  qtdParcelas: number;
  periodicidade: Periodicidade;
  proximaCobranca: string;
  dataFim: string | null;
  ativa: boolean;
  observacao: string | null;
  fixa: boolean;
};

export type CompraRequest = {
  cartaoId: number;
  categoriaId: number | null;
  descricao: string;
  valorTotal: number;
  qtdParcelas: number;
  dataCompra: string;
  primeiraFatura: string | null;
  observacao: string | null;
  fixa: boolean;
};

export type Pagina<T> = { itens: T[]; pagina: number; totalPaginas: number; totalItens: number };

export type PrevisaoFatura = { competencia: string; dataFechamento: string; dataVencimento: string };

export type ItemFatura = {
  compraId: number;
  descricao: string;
  dataCompra: string;
  numeroParcela: number;
  qtdParcelas: number;
  valor: number;
  categoria: Ref | null;
  /** Despesa fixa (seguro, assinatura): compra marcada ou gerada por recorrência fixa. */
  fixa: boolean;
};

/** Parcela de cobrança recorrente que ainda não virou compra (só previsão). */
export type ItemPrevisto = {
  recorrenciaId: number;
  descricao: string;
  dataCobranca: string;
  numeroParcela: number;
  qtdParcelas: number;
  valor: number;
  categoria: Ref | null;
  fixa: boolean;
};

export type SituacaoFatura = "aberta" | "fechada" | "vencida";

export type Fatura = {
  cartao: Ref;
  competencia: string;
  dataFechamento: string;
  dataVencimento: string;
  situacao: SituacaoFatura;
  /** Só o que já foi lançado. */
  total: number;
  /** Parte do total que é despesa fixa. */
  totalFixo: number;
  itens: ItemFatura[];
  /** Recorrentes previstos (fora do total). */
  totalPrevisto: number;
  previstos: ItemPrevisto[];
};

export type FaturasDoMes = { competencia: string; total: number; totalFixo: number; totalPrevisto: number; faturas: Fatura[] };

export type Dashboard = {
  competencia: string;
  totalMes: number;
  totalMesAnterior: number;
  comprometidoFuturo: number;
  cartoes: {
    cartao: Ref;
    totalMes: number;
    limite: number | null;
    emAberto: number;
    limiteDisponivel: number | null;
    dataFechamento: string;
    dataVencimento: string;
  }[];
  categorias: { categoria: Ref; total: number; limiteMensal: number | null }[];
  /** previstoRecorrente: cobranças recorrentes ainda não geradas que cairiam no mês (só previsão). */
  serie: { competencia: string; total: number; porCartao: { chave: number; total: number }[]; previstoRecorrente: number }[];
};

type ErrorResponse = { error?: string; message?: string; detalhes?: string[] | null };

// ---------- Infra ----------

export class ApiError extends Error {
  /** `error` do corpo (ex.: "Email Not Confirmed"), para distinguir respostas de mesmo status. */
  constructor(public status: number, message: string, public codigo?: string) {
    super(message);
  }
}

/** Login com e-mail ainda não confirmado (403, diferente de conta bloqueada). */
export const emailNaoConfirmado = (err: unknown) => err instanceof ApiError && err.codigo === "Email Not Confirmed";
/** PDF da fatura com senha (sem senha ou senha errada): a tela mostra o campo de senha. */
export const pdfPedeSenha = (err: unknown) => err instanceof ApiError && err.codigo === "PDF Password";

// ---------- Acesso vencido (402) ----------

/** Prazo do plano venceu: vai para a tela de pagamento. Navegação direta (não pelo AppShell):
 * várias telas só montam o AppShell depois de carregar os dados - justamente as chamadas que
 * voltam 402. */
function irParaRenovacao() {
  if (typeof window === "undefined") return;
  const destino = `${BASE_PATH}/renovar`;
  if (window.location.pathname !== destino) window.location.replace(destino);
}

type ResultadoAparelho = "ok" | "recusado" | "falhou";
let renovandoPeloAparelho: Promise<ResultadoAparelho> | null = null;

/**
 * "Manter conectado": troca o token de aparelho por um token de acesso novo. Uma troca por
 * vez (várias chamadas podem receber 401 juntas ao reabrir o app). "recusado" = o servidor
 * não aceita mais o aparelho (desconectado/vencido); "falhou" = rede - aí NÃO desloga.
 * `fetch` direto (não `chamar`) para não entrar em laço com o próprio 401.
 */
export function renovarPeloAparelho(): Promise<ResultadoAparelho> {
  if (!renovandoPeloAparelho) {
    renovandoPeloAparelho = (async (): Promise<ResultadoAparelho> => {
      const aparelho = aparelhoAtual();
      if (!aparelho) return "recusado";
      try {
        const res = await fetch(`${API_URL}/api/auth/aparelho/renovar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: aparelho.token }),
        });
        if (!res.ok) return res.status === 401 || res.status === 400 ? "recusado" : "falhou";
        const r = (await res.json()) as SessaoResponse;
        guardarTokenRenovado(r.token);
        guardarAcessoAte(r.acessoAte);
        return "ok";
      } catch {
        return "falhou";
      }
    })().finally(() => {
      renovandoPeloAparelho = null;
    });
  }
  return renovandoPeloAparelho;
}

async function chamar<T>(caminho: string, init: RequestInit = {}, token?: string, repetida = false): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  // FormData (upload de arquivo): o navegador põe o multipart com o boundary sozinho.
  if (init.body && !(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
  // O token que vai ao servidor é o renovado (session.ts), não o do login guardado na Sessao.
  const sessao = getSessaoSnapshot();
  const t = token ?? (sessao ? tokenAtual(sessao.token) : undefined);
  if (t) headers["Authorization"] = `Bearer ${t}`;

  const res = await fetch(`${API_URL}${caminho}`, { ...init, headers });
  // Acesso vencido (plano anual): tela de renovação.
  if (res.status === 402) irParaRenovacao();
  if (res.status === 401 && t) {
    // Token vencido/inválido. Com "Manter conectado", pega um novo pelo aparelho e repete UMA
    // vez; sem isso (ou se o aparelho foi desconectado), encerra a sessão e as telas
    // protegidas vão para o login.
    if (!repetida && aparelhoAtual()) {
      const r = await renovarPeloAparelho();
      if (r === "ok") return chamar<T>(caminho, init, undefined, true);
      if (r === "falhou") throw new ApiError(0, "Sem conexão com o servidor. Tente de novo.");
    }
    limparSessao();
  }
  if (!res.ok) {
    let codigo: string | undefined;
    let msg = `Erro ${res.status}`;
    try {
      const corpo = (await res.json()) as ErrorResponse;
      codigo = corpo.error;
      if (corpo.detalhes?.length) msg = corpo.detalhes.join("; ");
      else if (corpo.message) msg = corpo.message;
    } catch {
      /* corpo vazio */
    }
    throw new ApiError(res.status, msg, codigo);
  }
  // 204, e também 201 sem corpo (transferência, ajuste de saldo): nada para ler.
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : undefined) as T;
}

const json = (body: unknown) => JSON.stringify(body);

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

// ---------- Auth ----------

export const login = (email: string, senha: string, manterConectado: boolean) =>
  chamar<SessaoResponse>("/api/auth/login", { method: "POST", body: json({ email, senha, manterConectado }) });

/** "Sair" num aparelho conectado: desconecta no servidor. `keepalive` porque a tela já vai
 * para o login; falha de rede é ignorada (o token vence sozinho em 30 dias). */
export function sairDoAparelho(token: string) {
  void fetch(`${API_URL}/api/auth/aparelho/sair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {});
}

export const listarAparelhos = () => chamar<AparelhoConectado[]>("/api/auth/aparelhos");
export const desconectarAparelho = (id: number) => chamar<void>(`/api/auth/aparelhos/${id}`, { method: "DELETE" });
export const desconectarTodosAparelhos = () => chamar<void>("/api/auth/aparelhos", { method: "DELETE" });

/** Não loga: a conta só entra depois de abrir o link de confirmação mandado por e-mail. */
export const cadastrar = (nome: string, email: string, senha: string) =>
  chamar<{ email: string }>("/api/auth/cadastro", { method: "POST", body: json({ nome, email, senha }) });

/** Link do e-mail de confirmação: confirma e já devolve a sessão. */
export const confirmarEmail = (token: string) =>
  chamar<SessaoResponse>("/api/auth/confirmar-email", { method: "POST", body: json({ token }) }, "");

/** Sempre 204 (não revela se a conta existe); no máx. 3 e-mails por hora. */
export const reenviarConfirmacao = (email: string) =>
  chamar<void>("/api/auth/reenviar-confirmacao", { method: "POST", body: json({ email }) }, "");

export const renovarSessao = (token: string) =>
  chamar<SessaoResponse>("/api/auth/renovar", { method: "POST" }, token);

/** "Já paguei, verificar": sessão com o prazo atualizado (usa o token atual). */
export const verificarAcesso = () => chamar<SessaoResponse>("/api/auth/renovar", { method: "POST" });

// ---------- Plano anual (Pix) ----------

export type Assinatura = {
  acessoAte: string | null;
  vencido: boolean;
  diasRestantes: number | null;
  preco: number;
  /** Identificador da conta no Pix e na mensagem do WhatsApp (MF00012). */
  codigo: string;
  pixCopiaECola: string;
  /** data:image/svg+xml do QR Code. */
  pixQrCode: string;
  recebedor: string;
  /** Só dígitos, com DDI. */
  whatsapp: string;
};

export const verAssinatura = () => chamar<Assinatura>("/api/assinatura");

// ---------- Administração (só o dono do sistema) ----------

export type SituacaoUsuario = "ATIVO" | "VENCIDO" | "BLOQUEADO" | "NAO_CONFIRMADO";

export type UsuarioAdmin = {
  id: number;
  codigo: string;
  nome: string;
  email: string;
  criadoEm: string;
  ultimoLogin: string | null;
  admin: boolean;
  situacao: SituacaoUsuario;
  emailConfirmadoEm: string | null;
  bloqueadoEm: string | null;
  acessoAte: string | null;
  diasRestantes: number | null;
  cartoes: number;
  lancamentos: number;
  aparelhos: number;
};

export const listarUsuariosAdmin = () => chamar<UsuarioAdmin[]>("/api/admin/usuarios");
export const definirAcessoUsuario = (id: number, acessoAte: string | null) =>
  chamar<void>(`/api/admin/usuarios/${id}/acesso`, { method: "PUT", body: json({ acessoAte }) });
export const maisUmAnoUsuario = (id: number) =>
  chamar<{ acessoAte: string }>(`/api/admin/usuarios/${id}/mais-um-ano`, { method: "POST" });
export const bloquearUsuario = (id: number) => chamar<void>(`/api/admin/usuarios/${id}/bloquear`, { method: "POST" });
export const confirmarEmailUsuario = (id: number) =>
  chamar<void>(`/api/admin/usuarios/${id}/confirmar-email`, { method: "POST" });
export const reenviarConfirmacaoUsuario = (id: number) =>
  chamar<void>(`/api/admin/usuarios/${id}/reenviar-confirmacao`, { method: "POST" });
export const desbloquearUsuario = (id: number) => chamar<void>(`/api/admin/usuarios/${id}/desbloquear`, { method: "POST" });
/** Apaga tudo o que a pessoa cadastrou; a conta, a senha e o prazo ficam. */
export const zerarDadosUsuario = (id: number, email: string) =>
  chamar<void>(`/api/admin/usuarios/${id}/zerar-dados`, { method: "POST", body: json({ email }) });
export const excluirUsuario = (id: number, email: string) =>
  chamar<void>(`/api/admin/usuarios/${id}/excluir`, { method: "POST", body: json({ email }) });

// "Esqueci minha senha": públicas; token "" = sem Authorization mesmo com sessão no navegador.
export const pedirRedefinicaoSenha = (email: string) =>
  chamar<void>("/api/auth/esqueci-senha", { method: "POST", body: json({ email }) }, "");
export const redefinirSenha = (token: string, novaSenha: string) =>
  chamar<void>("/api/auth/redefinir-senha", { method: "POST", body: json({ token, novaSenha }) }, "");

export const trocarSenha = (senhaAtual: string, novaSenha: string) =>
  chamar<void>("/api/auth/trocar-senha", { method: "POST", body: json({ senhaAtual, novaSenha }) });

// ---------- Cartões ----------

export const listarCartoes = () => chamar<Cartao[]>("/api/cartoes");

/** Parcelas já lançadas nas próximas faturas de cada cartão (até 12 meses; `previsto` = recorrentes ainda não lançados). */
export type ProximasFaturas = {
  cartaoId: number;
  desde: string;
  comprometido: number;
  /** Parte do comprometido que é despesa fixa. */
  comprometidoFixo: number;
  faturas: number;
  meses: { competencia: string; total: number; fixo: number; previsto: number }[];
};

export const proximasFaturas = () => chamar<ProximasFaturas[]>("/api/cartoes/proximas-faturas");

export const criarCartao = (c: CartaoRequest) => chamar<Cartao>("/api/cartoes", { method: "POST", body: json(c) });
export const atualizarCartao = (id: number, c: CartaoRequest) =>
  chamar<Cartao>(`/api/cartoes/${id}`, { method: "PUT", body: json(c) });
export const excluirCartao = (id: number) => chamar<void>(`/api/cartoes/${id}`, { method: "DELETE" });

// ---------- Categorias ----------

export const listarCategorias = () => chamar<Categoria[]>("/api/categorias");
export const criarCategoria = (c: CategoriaRequest) =>
  chamar<Categoria>("/api/categorias", { method: "POST", body: json(c) });
export const atualizarCategoria = (id: number, c: CategoriaRequest) =>
  chamar<Categoria>(`/api/categorias/${id}`, { method: "PUT", body: json(c) });
export const excluirCategoria = (id: number) => chamar<void>(`/api/categorias/${id}`, { method: "DELETE" });

export type OrigemSugestao = "historico" | "palavra_chave" | "padrao";
export type SugestaoCategoria = { categoria: Categoria | null; origem: OrigemSugestao | null };

export const sugerirCategoria = (descricao: string) =>
  chamar<SugestaoCategoria>(`/api/categorias/sugestao${query({ descricao })}`);

// ---------- Compras ----------

export const listarCompras = (f: {
  cartaoId?: number | null;
  categoriaId?: number | null;
  busca?: string;
  emAberto?: boolean;
  /** Só as marcadas como despesa fixa e lançadas à mão (sem recorrência). */
  fixas?: boolean;
  /** Data da compra (yyyy-mm-dd), inclusive. */
  de?: string;
  ate?: string;
  pagina?: number;
}) => chamar<Pagina<Compra>>(`/api/compras${query(f)}`);

export const preverFatura = (cartaoId: number, dataCompra: string) =>
  chamar<PrevisaoFatura>(`/api/compras/previsao-fatura${query({ cartaoId, dataCompra })}`);

export const criarCompra = (c: CompraRequest) => chamar<Compra>("/api/compras", { method: "POST", body: json(c) });
export const atualizarCompra = (id: number, c: CompraRequest) =>
  chamar<Compra>(`/api/compras/${id}`, { method: "PUT", body: json(c) });
export const excluirCompra = (id: number) => chamar<void>(`/api/compras/${id}`, { method: "DELETE" });

// ---------- Importar fatura em PDF (Cartões) ----------

/** Compra reconstruída de uma linha da fatura (ver ImportacaoFaturaService no backend). */
export type ItemPreviaImportacao = {
  dataCompra: string;
  descricao: string;
  valorParcela: number;
  parcelaAtual: number;
  totalParcelas: number;
  valorTotal: number;
  categoriaId: number | null;
  aVencer: boolean;
  duplicada: boolean;
  selecionada: boolean;
};
export type PreviaImportacao = {
  competencia: string;
  competenciaDetectada: boolean;
  vencimento: string | null;
  itens: ItemPreviaImportacao[];
  creditosIgnorados: number;
};
/** false = servidor sem a chave da API (o botão não aparece). */
export const importacaoDisponivel = () => chamar<{ disponivel: boolean }>("/api/cartoes/importar-fatura/disponivel");
export function lerFaturaPdf(cartaoId: number, arquivo: File, senha?: string) {
  const dados = new FormData();
  dados.append("arquivo", arquivo);
  if (senha) dados.append("senha", senha);
  return chamar<PreviaImportacao>(`/api/cartoes/${cartaoId}/importar-fatura`, { method: "POST", body: dados });
}
export const criarComprasEmLote = (compras: CompraRequest[]) =>
  chamar<{ criadas: number }>("/api/compras/lote", { method: "POST", body: json({ compras }) });

// ---------- Recorrências (assinaturas, anuidades) ----------

export const listarRecorrencias = () => chamar<Recorrencia[]>("/api/recorrencias");
export const criarRecorrencia = (r: RecorrenciaRequest) =>
  chamar<Recorrencia>("/api/recorrencias", { method: "POST", body: json(r) });
export const atualizarRecorrencia = (id: number, r: RecorrenciaRequest) =>
  chamar<Recorrencia>(`/api/recorrencias/${id}`, { method: "PUT", body: json(r) });
export const excluirRecorrencia = (id: number) => chamar<void>(`/api/recorrencias/${id}`, { method: "DELETE" });

// ---------- Faturas / painel ----------

// ---------- Orçamento: contas, movimentos, contas fixas, tela do mês ----------

export type TipoConta = "CORRENTE" | "POUPANCA" | "DINHEIRO" | "INVESTIMENTO";
/** Contas do dia a dia (o resto - poupança e investimento - fica em "Demais contas" no painel). */
export const TIPOS_DIA_A_DIA: readonly TipoConta[] = ["CORRENTE", "DINHEIRO"];
/** Carteira que ninguém usou ainda (toda conta nova nasce com uma, zerada). Mesma regra do backend. */
export const carteiraSemUso = (c: Conta) => c.tipo === "DINHEIRO" && c.saldoInicial === 0 && c.saldo === 0;
/** Única carteira ativa: não pode ser excluída, desativada nem mudar de tipo (o backend também recusa). */
export const unicaCarteira = (c: Conta, contas: Conta[]) =>
  c.tipo === "DINHEIRO" && c.ativa && !contas.some((x) => x.id !== c.id && x.tipo === "DINHEIRO" && x.ativa);
export type Conta = {
  id: number;
  nome: string;
  tipo: TipoConta;
  titular: string | null;
  saldoInicial: number;
  dataSaldoInicial: string;
  padrao: boolean;
  cor: string;
  ativa: boolean;
  /** Saldo hoje (calculado). */
  saldo: number;
};
export type ContaRequest = Omit<Conta, "id" | "saldo">;

export type TipoLinhaExtrato =
  | "SALDO_INICIAL"
  | "RECEITA"
  | "DESPESA"
  | "FATURA"
  | "TRANSFERENCIA_ENTRADA"
  | "TRANSFERENCIA_SAIDA"
  | "AJUSTE";
export type LinhaExtrato = {
  tipo: TipoLinhaExtrato;
  id: number | null;
  data: string;
  descricao: string;
  detalhe: string | null;
  valor: number;
  saldo: number;
};
export type Extrato = { conta: Conta; mes: string; saldoAnterior: number; linhas: LinhaExtrato[]; saldoFinal: number };

export type TipoMovimento = "RECEITA" | "DESPESA";
/** ANTERIOR = venceu antes de o controle começar (não conta como atraso). */
export type Situacao = "PAGO" | "PENDENTE" | "ATRASADO" | "ANTERIOR";

export type Movimento = {
  id: number;
  tipo: TipoMovimento;
  descricao: string;
  categoria: Ref | null;
  valor: number;
  vencimento: string;
  conta: Ref | null;
  pagoEm: string | null;
  situacao: Situacao;
  recorrenteId: number | null;
  observacao: string | null;
};
export type MovimentoRequest = {
  tipo: TipoMovimento;
  descricao: string;
  categoriaId: number | null;
  valor: number;
  vencimento: string;
  contaId: number | null;
  pagoEm: string | null;
  observacao: string | null;
};

export type ContaFixa = {
  id: number;
  tipo: TipoMovimento;
  descricao: string;
  categoria: Ref | null;
  valor: number;
  diaVencimento: number;
  conta: Ref | null;
  inicio: string;
  fim: string | null;
  ativa: boolean;
};
export type ContaFixaRequest = {
  tipo: TipoMovimento;
  descricao: string;
  categoriaId: number | null;
  valor: number;
  diaVencimento: number;
  contaId: number | null;
  inicio: string | null;
  fim: string | null;
  ativa: boolean;
};

export type FaturaOrcamento = {
  cartao: Ref;
  competencia: string;
  dataFechamento: string;
  dataVencimento: string;
  total: number;
  /** Ainda não fechou: o valor pode mudar. */
  aberta: boolean;
  situacao: Situacao;
  pagamento: { id: number; valor: number; data: string; conta: Ref } | null;
  contaSugerida: Ref | null;
};

export type Orcamento = {
  mes: string;
  hoje: string;
  contas: Conta[];
  saldoHoje: number;
  saldoPrevistoFimMes: number | null;
  receitas: Movimento[];
  despesas: Movimento[];
  faturas: FaturaOrcamento[];
  receitasPrevisto: number;
  receitasRealizado: number;
  despesasPrevisto: number;
  despesasRealizado: number;
  atrasados: { quantidade: number; total: number };
  proximos7Dias: { quantidade: number; total: number };
  inicioDoControle: string | null;
  /** Despesas fixas nas faturas do mês: só para ver (o valor já está na fatura). */
  fixasCartao: FixaCartao[];
  fixasCartaoTotal: number;
};

export type FixaCartao = {
  /** null quando `previsto` (cobrança de recorrência que ainda não virou compra). */
  compraId: number | null;
  recorrenciaId: number | null;
  descricao: string;
  cartao: Ref;
  numero: number;
  qtdParcelas: number;
  valor: number;
  previsto: boolean;
};

export const listarContas = () => chamar<Conta[]>("/api/contas");
export const criarConta = (c: ContaRequest) => chamar<Conta>("/api/contas", { method: "POST", body: json(c) });
export const atualizarConta = (id: number, c: ContaRequest) =>
  chamar<Conta>(`/api/contas/${id}`, { method: "PUT", body: json(c) });
export const excluirConta = (id: number) => chamar<void>(`/api/contas/${id}`, { method: "DELETE" });
export const extratoConta = (id: number, mes: string) => chamar<Extrato>(`/api/contas/${id}/extrato${query({ mes })}`);
export const ajustarSaldo = (id: number, saldoInformado: number, data: string) =>
  chamar<void>(`/api/contas/${id}/ajustes`, { method: "POST", body: json({ saldoInformado, data }) });
export const excluirAjuste = (id: number) => chamar<void>(`/api/ajustes/${id}`, { method: "DELETE" });
export const transferir = (t: { contaOrigemId: number; contaDestinoId: number; valor: number; data: string; descricao: string | null }) =>
  chamar<void>("/api/transferencias", { method: "POST", body: json(t) });
export const excluirTransferencia = (id: number) => chamar<void>(`/api/transferencias/${id}`, { method: "DELETE" });

export const orcamentoDoMes = (mes: string) => chamar<Orcamento>(`/api/orcamento${query({ mes })}`);

/** Mês seguinte nos cards do painel (só o que o card "Já devo em" usa). */
export type ProximoMesPainel = {
  mes: string;
  despesas: Movimento[];
  faturas: { cartao: Ref; total: number; aberta: boolean; pagamento: { id: number; valor: number; data: string; conta: Ref } | null }[];
  receitasPrevisto: number;
};

/** Destaque "Como está o mês" do painel (sempre o mês de hoje). Nulo sem contas cadastradas. */
export type ResumoMesPainel = {
  saldoHoje: number;
  entra: number;
  saiDespesas: number;
  saiFaturas: number;
  saldoPrevisto: number;
  /** Despesas fixas + faturas do mês e quanto delas já foi pago. */
  contasDoMes: number;
  contasPagas: number;
};

export type PainelOrcamento = {
  mesAtual: string;
  despesasFixasAtual: Movimento[];
  proximo: ProximoMesPainel;
  /** `?`: o front pode entrar no ar antes do backend (deploys separados). */
  resumo?: ResumoMesPainel | null;
};

export const orcamentoDoPainel = () => chamar<PainelOrcamento>("/api/orcamento/painel");

export const criarMovimento = (m: MovimentoRequest) => chamar<Movimento>("/api/movimentos", { method: "POST", body: json(m) });
export const atualizarMovimento = (id: number, m: MovimentoRequest) =>
  chamar<Movimento>(`/api/movimentos/${id}`, { method: "PUT", body: json(m) });
export const excluirMovimento = (id: number) => chamar<void>(`/api/movimentos/${id}`, { method: "DELETE" });
export const pagarMovimento = (id: number, p: { data: string; valor: number | null; contaId: number | null }) =>
  chamar<Movimento>(`/api/movimentos/${id}/pagamento`, { method: "POST", body: json(p) });
export const desfazerPagamentoMovimento = (id: number) =>
  chamar<Movimento>(`/api/movimentos/${id}/pagamento`, { method: "DELETE" });

export const pagarFatura = (cartaoId: number, mes: string, p: { data: string; valor: number | null; contaId: number | null }) =>
  chamar<void>(`/api/orcamento/faturas/${cartaoId}/${mes}/pagamento`, { method: "POST", body: json(p) });
export const desfazerPagamentoFatura = (cartaoId: number, mes: string) =>
  chamar<void>(`/api/orcamento/faturas/${cartaoId}/${mes}/pagamento`, { method: "DELETE" });

export const listarContasFixas = () => chamar<ContaFixa[]>("/api/contas-fixas");
export const criarContaFixa = (r: ContaFixaRequest) => chamar<ContaFixa>("/api/contas-fixas", { method: "POST", body: json(r) });
export const atualizarContaFixa = (id: number, r: ContaFixaRequest) =>
  chamar<ContaFixa>(`/api/contas-fixas/${id}`, { method: "PUT", body: json(r) });
export const excluirContaFixa = (id: number) => chamar<void>(`/api/contas-fixas/${id}`, { method: "DELETE" });

// ---------- Compartilhamento do painel (link somente leitura) ----------

export type Compartilhamento = { id: number; nome: string; criadoEm: string; ultimoAcesso: string | null };
/** `token` só vem na criação - depois disso não dá para recuperar o link. */
export type CompartilhamentoCriado = { compartilhamento: Compartilhamento; token: string };

export const listarCompartilhamentos = () => chamar<Compartilhamento[]>("/api/compartilhamentos");
export const criarCompartilhamento = (nome: string) =>
  chamar<CompartilhamentoCriado>("/api/compartilhamentos", { method: "POST", body: json({ nome }) });
export const revogarCompartilhamento = (id: number) => chamar<void>(`/api/compartilhamentos/${id}`, { method: "DELETE" });

/** Link que o dono manda. O token vai depois do # (nunca chega a servidor nenhum na URL). */
export const linkCompartilhamento = (token: string) => `${window.location.origin}${BASE_PATH}/ver#${token}`;

/** Chamadas da página pública: sem sessão, token no header. Não mexe na sessão de quem
 * estiver logado no mesmo navegador. */
async function chamarPublico<T>(caminho: string, token: string): Promise<T> {
  const res = await fetch(`${API_URL}${caminho}`, { headers: { "X-Painel-Token": token } });
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      const corpo = (await res.json()) as ErrorResponse;
      if (corpo.message) msg = corpo.message;
    } catch {
      /* corpo vazio */
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export const painelPublicoInfo = (token: string) =>
  chamarPublico<{ dono: string; mesAtual: string }>("/api/publico/painel/info", token);
export const painelPublicoDashboard = (token: string, mes: string) =>
  chamarPublico<Dashboard>(`/api/publico/painel/dashboard${query({ mes })}`, token);
export const painelPublicoFaturas = (token: string, mes: string) =>
  chamarPublico<FaturasDoMes>(`/api/publico/painel/faturas${query({ mes })}`, token);

/** Mês da fatura em aberto hoje (onde Painel e Faturas abrem). */
export const faturaAtual = () => chamar<{ mes: string }>("/api/faturas/atual");

/** Sem mês (null), a fatura em aberto hoje. */
export const faturasDoMes = (mes: string | null) => chamar<FaturasDoMes>(`/api/faturas${query({ mes })}`);
/** Item de "Últimos dias" no painel. `valor` sempre positivo; `sentido` diz se entrou ou saiu. */
export type Atividade = {
  tipo: "COMPRA" | "RECEITA" | "DESPESA" | "FATURA" | "TRANSFERENCIA";
  id: number;
  data: string;
  descricao: string;
  detalhe: string | null;
  valor: number;
  sentido: "ENTRADA" | "SAIDA" | "NEUTRO";
  cor: string | null;
};
export const atividadesRecentes = (dias = 7) => chamar<Atividade[]>(`/api/dashboard/recentes${query({ dias })}`);

/** Sem mês (null), a fatura em aberto hoje; a resposta diz qual é em `competencia`. */
export const dashboard = (mes: string | null) => chamar<Dashboard>(`/api/dashboard${query({ mes })}`);

/** Lista de Lançamentos: compra no cartão, débito/Pix (despesa avulsa) ou transferência. */
export type TipoLancamento = "CARTAO" | "DEBITO" | "TRANSFERENCIA";
export type TransferenciaItem = { id: number; descricao: string | null; valor: number; data: string; origem: Ref; destino: Ref };
export type Lancamento =
  | { tipo: "CARTAO"; data: string; compra: Compra }
  | { tipo: "DEBITO"; data: string; movimento: Movimento }
  | { tipo: "TRANSFERENCIA"; data: string; transferencia: TransferenciaItem };

export const listarLancamentos = (f: {
  tipo?: TipoLancamento | null;
  cartaoId?: number | null;
  categoriaId?: number | null;
  busca?: string;
  emAberto?: boolean;
  /** Data (yyyy-mm-dd), inclusive: da compra, do débito ou da transferência. */
  de?: string;
  ate?: string;
  pagina?: number;
}) => chamar<Pagina<Lancamento>>(`/api/lancamentos${query(f)}`);

/** Gráfico "Receitas x Despesas" do painel (caixa das contas do dia a dia). */
export type ValorRealizadoPrevisto = { realizado: number; previsto: number };
export type ReceitasDespesasMes = {
  mes: string;
  receitas: ValorRealizadoPrevisto;
  fixas: ValorRealizadoPrevisto;
  faturas: ValorRealizadoPrevisto;
  debito: ValorRealizadoPrevisto;
  /** Correntes → poupança/investimento, menos resgates. Não é gasto. */
  guardado: ValorRealizadoPrevisto;
};
export const receitasDespesas = () => chamar<ReceitasDespesasMes[]>("/api/dashboard/receitas-despesas");
