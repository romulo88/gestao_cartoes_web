"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { Button, Campo, Cartao, Erro, Input } from "@/components/ui";
import {
  AparelhoConectado,
  Assinatura,
  desconectarAparelho,
  desconectarTodosAparelhos,
  listarAparelhos,
  trocarSenha,
  verAssinatura,
} from "@/lib/api";
import { brl, dataBr } from "@/lib/format";
import { aparelhoAtual, deixarDeManterConectado } from "@/lib/session";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

export default function ContaPage() {
  const sessao = useSessaoObrigatoria();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  // Muda para a lista de aparelhos recarregar (a troca de senha desconecta todos).
  const [versaoAparelhos, setVersaoAparelhos] = useState(0);

  if (!sessao) return null;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOk(false);
    try {
      await trocarSenha(atual, nova);
      // O servidor desconectou todos os aparelhos com "Manter conectado" (este também).
      deixarDeManterConectado();
      setAtual("");
      setNova("");
      setOk(true);
      setVersaoAparelhos((v) => v + 1);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível trocar a senha.");
    }
  }

  return (
    <AppShell sessao={sessao}>
      <Titulo>Minha conta</Titulo>
      <Cartao className="max-w-md">
        <p className="text-sm text-slate-900">{sessao.nome}</p>
        <p className="text-sm text-slate-500">{sessao.email}</p>
        <form onSubmit={salvar} className="mt-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Trocar senha</h2>
          <Campo label="Senha atual">
            <Input type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} required />
          </Campo>
          <Campo label="Nova senha (mín. 8 caracteres)">
            <Input type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} required minLength={8} />
          </Campo>
          <Erro mensagem={erro} />
          {ok && <p className="text-sm text-green-700">Senha alterada. Os aparelhos com “Manter conectado” foram desconectados.</p>}
          <Button type="submit">Salvar</Button>
        </form>
      </Cartao>
      <PlanoAcesso />
      <AparelhosConectados key={versaoAparelhos} />
    </AppShell>
  );
}

/** Prazo do plano anual e o caminho para renovar antes de vencer. Sem prazo: não mostra nada. */
function PlanoAcesso() {
  const [dados, setDados] = useState<Assinatura | null>(null);

  useEffect(() => {
    verAssinatura().then(setDados).catch(() => {});
  }, []);

  if (!dados || dados.acessoAte == null) return null;
  const d = dados.diasRestantes ?? 0;
  const acabando = d <= 7;
  return (
    <Cartao className="mt-6 max-w-md">
      <h2 className="text-sm font-semibold text-slate-900">Plano</h2>
      <p className={`mt-2 text-sm ${acabando ? "text-amber-700" : "text-slate-600"}`}>
        Acesso até <strong>{dataBr(dados.acessoAte)}</strong> ({d === 0 ? "vence hoje" : d === 1 ? "falta 1 dia" : `faltam ${d} dias`})
      </p>
      <Link href="/renovar" className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline">
        Renovar por 1 ano ({brl(dados.preco)}) →
      </Link>
    </Cartao>
  );
}

/** Aparelhos com "Manter conectado": quando foi o último uso e desconectar (um ou todos). */
function AparelhosConectados() {
  const [lista, setLista] = useState<AparelhoConectado[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const esteId = aparelhoAtual()?.id ?? null;

  function carregar() {
    listarAparelhos().then(setLista).catch((e) => setErro(e.message));
  }

  useEffect(carregar, []);

  async function desconectar(a: AparelhoConectado) {
    const este = a.id === esteId;
    if (!confirm(este ? "Desconectar este aparelho? Ao fechar o navegador, vai pedir a senha de novo." : `Desconectar "${a.descricao}"?`)) return;
    try {
      await desconectarAparelho(a.id);
      if (este) deixarDeManterConectado();
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível desconectar.");
    }
  }

  async function desconectarTodos() {
    if (!confirm("Desconectar todos os aparelhos (inclusive este)? Cada um vai pedir a senha de novo.")) return;
    try {
      await desconectarTodosAparelhos();
      deixarDeManterConectado();
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível desconectar.");
    }
  }

  const quando = (iso: string) => `${dataBr(iso.slice(0, 10))} ${iso.slice(11, 16)}`;

  return (
    <Cartao className="mt-6 max-w-xl">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Aparelhos conectados</h2>
        {lista && lista.length > 0 && (
          <Button type="button" variant="danger" onClick={desconectarTodos} className="!px-4 !py-1.5 !text-xs">
            Desconectar todos
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-500">
        Onde você entrou com <strong>“Manter conectado”</strong>. Cada um fica conectado por 30 dias desde o último uso. Perdeu o celular?
        Desconecte aqui.
      </p>
      <Erro mensagem={erro} />
      {lista && lista.length === 0 && <p className="mt-4 text-sm text-slate-400">Nenhum aparelho com “Manter conectado”.</p>}
      {lista && lista.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
          {lista.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {a.descricao}
                  {a.id === esteId && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-normal text-blue-700">este aparelho</span>}
                </p>
                <p className="text-xs text-slate-500">
                  conectado em {quando(a.conectadoEm)} · último uso {quando(a.ultimoUso)}
                </p>
              </div>
              <Button type="button" variant="secondary" onClick={() => desconectar(a)} className="shrink-0 !px-4 !py-1.5 !text-xs">
                Desconectar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}
