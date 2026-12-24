"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell, Titulo } from "@/components/app-shell";
import { Button, Campo, Cartao, Erro, Input, Modal, Select } from "@/components/ui";
import {
  bloquearUsuario,
  confirmarEmailUsuario,
  definirAcessoUsuario,
  desbloquearUsuario,
  excluirUsuario,
  listarUsuariosAdmin,
  maisUmAnoUsuario,
  reenviarConfirmacaoUsuario,
  UsuarioAdmin,
  zerarDadosUsuario,
} from "@/lib/api";
import { dataBr } from "@/lib/format";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** "Vence logo": teste grátis ou plano acabando - quem vale a pena lembrar de renovar. */
const DIAS_VENCE_LOGO = 7;

type Filtro = "" | "ATIVO" | "VENCE_LOGO" | "VENCIDO" | "BLOQUEADO" | "NAO_CONFIRMADO" | "SEM_PRAZO";

const venceLogo = (u: UsuarioAdmin) => u.situacao === "ATIVO" && u.diasRestantes != null && u.diasRestantes <= DIAS_VENCE_LOGO;

/** "2026-12-09T22:10:05" → "09/12/2026 22:10" */
function dataHora(iso: string | null): string {
  if (!iso) return "nunca";
  return `${dataBr(iso.slice(0, 10))} ${iso.slice(11, 16)}`;
}

function textoAcesso(u: UsuarioAdmin): string {
  if (u.acessoAte == null) return "sem prazo";
  if (u.situacao === "VENCIDO") return `venceu em ${dataBr(u.acessoAte)}`;
  const d = u.diasRestantes ?? 0;
  return `até ${dataBr(u.acessoAte)} (${d === 0 ? "vence hoje" : d === 1 ? "falta 1 dia" : `faltam ${d} dias`})`;
}

const CHIP: Record<UsuarioAdmin["situacao"], { texto: string; classe: string }> = {
  ATIVO: { texto: "Ativo", classe: "bg-emerald-50 text-emerald-700" },
  VENCIDO: { texto: "Vencido", classe: "bg-amber-50 text-amber-700" },
  BLOQUEADO: { texto: "Bloqueado", classe: "bg-red-50 text-red-700" },
  NAO_CONFIRMADO: { texto: "E-mail não confirmado", classe: "bg-slate-100 text-slate-600" },
};

const quantidades = (u: UsuarioAdmin) =>
  `${u.cartoes} ${u.cartoes === 1 ? "cartão" : "cartões"}, ${u.lancamentos} ${u.lancamentos === 1 ? "lançamento" : "lançamentos"}`;

const BOTAO_PEQUENO = "rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-50";

export default function AdminPage() {
  const sessao = useSessaoObrigatoria();
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("");
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [editandoData, setEditandoData] = useState<UsuarioAdmin | null>(null);
  const [excluindo, setExcluindo] = useState<UsuarioAdmin | null>(null);
  const [zerando, setZerando] = useState<UsuarioAdmin | null>(null);

  const carregar = useCallback(async () => {
    try {
      setUsuarios(await listarUsuariosAdmin());
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os usuários.");
    }
  }, []);

  useEffect(() => {
    if (!sessao) return;
    listarUsuariosAdmin()
      .then(setUsuarios)
      .catch((e) => setErro(e instanceof Error ? e.message : "Não foi possível carregar os usuários."));
  }, [sessao]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (usuarios ?? []).filter((u) => {
      if (termo && !`${u.nome} ${u.email} ${u.codigo}`.toLowerCase().includes(termo)) return false;
      if (filtro === "VENCE_LOGO") return venceLogo(u);
      if (filtro === "SEM_PRAZO") return u.acessoAte == null;
      return !filtro || u.situacao === filtro;
    });
  }, [usuarios, busca, filtro]);

  if (!sessao) return null;

  async function acao(u: UsuarioAdmin, fazer: () => Promise<unknown>, mensagem: string) {
    setOcupado(u.id);
    setErro(null);
    setAviso(null);
    try {
      await fazer();
      setAviso(mensagem);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setOcupado(null);
    }
  }

  const total = usuarios?.length ?? 0;
  const contar = (f: (u: UsuarioAdmin) => boolean) => (usuarios ?? []).filter(f).length;

  return (
    <AppShell sessao={sessao}>
      <Titulo>Administração</Titulo>

      {usuarios && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Resumo titulo="Contas" valor={total} onClick={() => setFiltro("")} />
          <Resumo titulo="Ativas" valor={contar((u) => u.situacao === "ATIVO")} onClick={() => setFiltro("ATIVO")} />
          <Resumo
            titulo={`Vencem em ${DIAS_VENCE_LOGO} dias`}
            valor={contar(venceLogo)}
            destaque="text-amber-700"
            onClick={() => setFiltro("VENCE_LOGO")}
          />
          <Resumo
            titulo="Vencidas · bloqueadas"
            valor={`${contar((u) => u.situacao === "VENCIDO")} · ${contar((u) => u.situacao === "BLOQUEADO")}`}
            onClick={() => setFiltro("VENCIDO")}
          />
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <Input placeholder="Buscar nome, e-mail ou código" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="w-full sm:w-56">
          <Select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            <option value="">Todas as contas</option>
            <option value="ATIVO">Ativas</option>
            <option value="VENCE_LOGO">Vencem em {DIAS_VENCE_LOGO} dias</option>
            <option value="VENCIDO">Vencidas</option>
            <option value="BLOQUEADO">Bloqueadas</option>
            <option value="NAO_CONFIRMADO">E-mail não confirmado</option>
            <option value="SEM_PRAZO">Sem prazo</option>
          </Select>
        </div>
      </div>

      {erro && (
        <div className="mb-4">
          <Erro mensagem={erro} />
        </div>
      )}
      {aviso && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{aviso}</p>}

      {usuarios && visiveis.length === 0 && <p className="text-sm text-slate-400">Nenhuma conta com esse filtro.</p>}

      <div className="space-y-3">
        {visiveis.map((u) => {
          const euMesmo = u.id === sessao.usuarioId;
          const protegido = euMesmo || u.admin;
          return (
            <Cartao key={u.id}>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    <span className="truncate">{u.nome}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${CHIP[u.situacao].classe}`}>{CHIP[u.situacao].texto}</span>
                    {u.admin && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">admin</span>}
                    {euMesmo && <span className="text-xs font-normal text-slate-400">(você)</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">{u.email}</p>
                </div>
                <span className="font-mono text-xs text-slate-400">{u.codigo}</span>
              </div>

              <p className="mt-2 text-xs text-slate-500">
                Cadastro {dataBr(u.criadoEm.slice(0, 10))} · último acesso {dataHora(u.ultimoLogin)} · {u.cartoes}{" "}
                {u.cartoes === 1 ? "cartão" : "cartões"} · {u.lancamentos} {u.lancamentos === 1 ? "lançamento" : "lançamentos"} ·{" "}
                {u.aparelhos} {u.aparelhos === 1 ? "aparelho conectado" : "aparelhos conectados"}
                {u.bloqueadoEm && <> · bloqueada em {dataHora(u.bloqueadoEm)}</>}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <p className={`text-sm ${u.situacao === "VENCIDO" ? "text-amber-700" : venceLogo(u) ? "text-amber-700" : "text-slate-700"}`}>
                  Acesso {textoAcesso(u)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {!u.emailConfirmadoEm && (
                    <>
                      <button
                        disabled={ocupado === u.id}
                        onClick={() => acao(u, () => reenviarConfirmacaoUsuario(u.id), `Link de confirmação reenviado para ${u.email}.`)}
                        className={`${BOTAO_PEQUENO} border-slate-300 text-slate-900 hover:bg-slate-50`}
                      >
                        Reenviar link
                      </button>
                      <button
                        disabled={ocupado === u.id}
                        onClick={() => {
                          if (window.confirm(`Confirmar o e-mail de ${u.nome} sem o link? Use só se você conferiu que o e-mail é dela.`)) {
                            void acao(u, () => confirmarEmailUsuario(u.id), `E-mail de ${u.nome} confirmado.`);
                          }
                        }}
                        className={`${BOTAO_PEQUENO} border-emerald-300 text-emerald-700 hover:bg-emerald-50`}
                      >
                        Confirmar e-mail
                      </button>
                    </>
                  )}
                  <button
                    disabled={ocupado === u.id}
                    onClick={() =>
                      acao(u, () => maisUmAnoUsuario(u.id), `${u.nome}: +1 ano de acesso.`)
                    }
                    className={`${BOTAO_PEQUENO} border-slate-900 bg-slate-900 text-white hover:bg-slate-800`}
                  >
                    +1 ano
                  </button>
                  <button
                    disabled={ocupado === u.id}
                    onClick={() => setEditandoData(u)}
                    className={`${BOTAO_PEQUENO} border-slate-300 text-slate-900 hover:bg-slate-50`}
                  >
                    Alterar data
                  </button>
                  {!protegido &&
                    (u.situacao === "BLOQUEADO" ? (
                      <button
                        disabled={ocupado === u.id}
                        onClick={() => acao(u, () => desbloquearUsuario(u.id), `${u.nome} desbloqueada.`)}
                        className={`${BOTAO_PEQUENO} border-slate-300 text-slate-900 hover:bg-slate-50`}
                      >
                        Desbloquear
                      </button>
                    ) : (
                      <button
                        disabled={ocupado === u.id}
                        onClick={() => {
                          if (window.confirm(`Bloquear ${u.nome}? A pessoa não consegue mais entrar (nada é apagado).`)) {
                            void acao(u, () => bloquearUsuario(u.id), `${u.nome} bloqueada.`);
                          }
                        }}
                        className={`${BOTAO_PEQUENO} border-red-200 text-red-600 hover:bg-red-50`}
                      >
                        Bloquear
                      </button>
                    ))}
                  {!protegido && (
                    <button
                      disabled={ocupado === u.id}
                      onClick={() => setZerando(u)}
                      className={`${BOTAO_PEQUENO} border-red-200 text-red-600 hover:bg-red-50`}
                    >
                      Zerar dados
                    </button>
                  )}
                  {!protegido && (
                    <button
                      disabled={ocupado === u.id}
                      onClick={() => setExcluindo(u)}
                      className={`${BOTAO_PEQUENO} border-red-200 text-red-600 hover:bg-red-50`}
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </div>
            </Cartao>
          );
        })}
      </div>

      {editandoData && (
        <ModalData
          usuario={editandoData}
          onFechar={() => setEditandoData(null)}
          onSalvar={(data) => {
            const u = editandoData;
            setEditandoData(null);
            void acao(
              u,
              () => definirAcessoUsuario(u.id, data),
              data ? `${u.nome}: acesso até ${dataBr(data)}.` : `${u.nome}: acesso sem prazo.`,
            );
          }}
        />
      )}

      {excluindo && (
        <ModalConfirmarEmail
          titulo="Excluir conta"
          botao="Excluir para sempre"
          enviandoTexto="Excluindo..."
          usuario={excluindo}
          onFechar={() => setExcluindo(null)}
          onConfirmar={async (email) => {
            await excluirUsuario(excluindo.id, email);
            setAviso(`Conta de ${excluindo.nome} excluída.`);
            setExcluindo(null);
            await carregar();
          }}
        >
          <p className="text-sm text-slate-700">
            Isto apaga a conta de <strong>{excluindo.nome}</strong> e <strong>tudo</strong> o que ela cadastrou ({quantidades(excluindo)},
            contas, categorias). Não dá para desfazer.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Se a ideia é só impedir o acesso, use Bloquear. Para recomeçar do zero na mesma conta, use Zerar dados.
          </p>
        </ModalConfirmarEmail>
      )}

      {zerando && (
        <ModalConfirmarEmail
          titulo="Zerar dados"
          botao="Zerar dados"
          enviandoTexto="Zerando..."
          usuario={zerando}
          onFechar={() => setZerando(null)}
          onConfirmar={async (email) => {
            await zerarDadosUsuario(zerando.id, email);
            setErro(null);
            setAviso(`Dados de ${zerando.nome} apagados. A conta e o prazo de acesso continuam.`);
            setZerando(null);
            await carregar();
          }}
        >
          <p className="text-sm text-slate-700">
            Isto apaga <strong>tudo</strong> o que <strong>{zerando.nome}</strong> cadastrou: {quantidades(zerando)}, bancos, contas fixas,
            assinaturas, categorias criadas e o link compartilhado. Não dá para desfazer.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Ficam a conta, a senha e o acesso ({textoAcesso(zerando)}). As categorias padrão são recriadas.
          </p>
        </ModalConfirmarEmail>
      )}
    </AppShell>
  );
}

function Resumo({
  titulo,
  valor,
  destaque,
  onClick,
}: {
  titulo: string;
  valor: number | string;
  destaque?: string;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300">
      <span className="block text-xs text-slate-500">{titulo}</span>
      <span className={`mt-1 block text-xl font-semibold ${destaque ?? "text-slate-900"}`}>{valor}</span>
    </button>
  );
}

function ModalData({
  usuario,
  onFechar,
  onSalvar,
}: {
  usuario: UsuarioAdmin;
  onFechar: () => void;
  onSalvar: (data: string | null) => void;
}) {
  const [data, setData] = useState(usuario.acessoAte ?? "");
  return (
    <Modal titulo={`Acesso de ${usuario.nome}`} aberto onFechar={onFechar}>
      <p className="mb-4 text-sm text-slate-500">Último dia em que a conta pode entrar. Hoje: {textoAcesso(usuario)}.</p>
      <Campo label="Acesso até">
        <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </Campo>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => onSalvar(null)}>
          Sem prazo
        </Button>
        <Button disabled={!data} onClick={() => onSalvar(data)}>
          Salvar
        </Button>
      </div>
    </Modal>
  );
}

/** Ação sem volta: só libera o botão depois de digitar o e-mail da conta. */
function ModalConfirmarEmail({
  titulo,
  botao,
  enviandoTexto,
  usuario,
  children,
  onFechar,
  onConfirmar,
}: {
  titulo: string;
  botao: string;
  enviandoTexto: string;
  usuario: UsuarioAdmin;
  children: React.ReactNode;
  onFechar: () => void;
  onConfirmar: (email: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const confere = email.trim().toLowerCase() === usuario.email.toLowerCase();

  async function confirmar() {
    setEnviando(true);
    setErro(null);
    try {
      await onConfirmar(email.trim());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir.");
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={titulo} aberto onFechar={onFechar}>
      {children}
      <div className="mt-4">
        <Campo label={`Digite o e-mail da conta (${usuario.email}) para confirmar`}>
          <Input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
      </div>
      <div className="mt-3">
        <Erro mensagem={erro} />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onFechar}>
          Cancelar
        </Button>
        <Button variant="danger" disabled={!confere || enviando} onClick={confirmar}>
          {enviando ? enviandoTexto : botao}
        </Button>
      </div>
    </Modal>
  );
}
