"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IconeMarca, IconeSair } from "@/components/icones";
import { NOME_PRODUTO } from "@/lib/marca";
import { sairDoAparelho, verificarAcesso } from "@/lib/api";
import { dataBr } from "@/lib/format";
import {
  aparelhoAtual,
  assinarAcesso,
  guardarAcessoAte,
  guardarTokenRenovado,
  lerAcessoAte,
  limparSessao,
  Sessao,
} from "@/lib/session";
import { useRenovacaoSessao } from "@/lib/use-renovacao-sessao";

const ITENS = [
  { href: "/painel", label: "Painel" },
  { href: "/orcamento", label: "Orçamento" },
  { href: "/contas", label: "Contas" },
  { href: "/cartoes", label: "Cartões" },
  { href: "/lancamentos", label: "Lançamentos" },
  { href: "/recorrentes", label: "Recorrentes" },
  { href: "/faturas", label: "Faturas" },
  { href: "/categorias", label: "Categorias" },
];

/** Só para o dono do sistema (a API confere de novo: 403 para os demais). */
const ITEM_ADMIN = { href: "/admin", label: "Administração" };

/** Topo escuro com a navegação (mesmo visual do Commander) + área de conteúdo. */
export function AppShell({ sessao, children }: { sessao: Sessao; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  useRenovacaoSessao();

  function sair() {
    // "Manter conectado": desconecta o aparelho também no servidor (não só no navegador).
    const aparelho = aparelhoAtual();
    if (aparelho) sairDoAparelho(aparelho.token);
    limparSessao();
    router.replace("/login");
  }

  const itens = sessao.admin ? [...ITENS, ITEM_ADMIN] : ITENS;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="relative bg-slate-900 px-4 py-3 text-white sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:w-auto">
            <Link href="/painel" className="flex items-center gap-2 hover:opacity-80">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/20 ring-1 ring-blue-400/40">
                <IconeMarca className="h-4 w-4 text-blue-300" />
              </div>
              <span className="text-sm font-medium tracking-wide">{NOME_PRODUTO}</span>
            </Link>
            <nav className="-mx-1 flex w-full items-center overflow-x-auto px-1 sm:mx-0 sm:w-auto sm:border-l sm:border-blue-300/50 sm:pl-3">
              {itens.map((item, i) => {
                const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <span key={item.href} className="flex items-center whitespace-nowrap">
                    {i > 0 && <span className="mx-2 text-blue-300/50">|</span>}
                    <Link
                      href={item.href}
                      className={`text-xs font-medium ${ativo ? "text-white underline decoration-blue-400 underline-offset-4" : "text-slate-300 hover:text-white"}`}
                    >
                      {item.label}
                    </Link>
                  </span>
                );
              })}
            </nav>
          </div>
          <div className="absolute right-4 top-3 flex items-center gap-3 text-sm sm:static">
            <PrazoAcesso className="hidden lg:inline-flex" />
            <Link href="/conta" className="max-w-[160px] truncate text-slate-300 hover:text-white" title={sessao.email}>
              {sessao.nome}
            </Link>
            <button onClick={sair} className="flex items-center gap-1 text-slate-300 hover:text-white">
              <IconeSair className="h-4 w-4" />
              Sair
            </button>
          </div>
        </div>
        <div className="mx-auto mt-2 max-w-6xl lg:hidden">
          <PrazoAcesso className="inline-flex" />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

/** Dias até o último dia com acesso (0 = vence hoje), pelo calendário local. */
function diasAte(iso: string): number {
  const [a, m, d] = iso.split("-").map(Number);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((new Date(a, m - 1, d).getTime() - hoje.getTime()) / 86_400_000);
}

const nadaMuda = () => () => {};

/**
 * Validade do acesso, sempre à vista no topo (pedido do Romulo). Sem prazo (dono, contas antigas)
 * não mostra nada. Faltando 7 dias ou menos fica âmbar e chama para renovar. Leva para /renovar.
 * Sessão de antes deste campo: busca uma vez (renova o token junto).
 */
function PrazoAcesso({ className }: { className: string }) {
  const acessoAte = useSyncExternalStore(assinarAcesso, lerAcessoAte, () => undefined);
  const montado = useSyncExternalStore(nadaMuda, () => true, () => false);

  useEffect(() => {
    if (lerAcessoAte() !== undefined) return;
    verificarAcesso()
      .then((r) => {
        guardarTokenRenovado(r.token);
        guardarAcessoAte(r.acessoAte);
      })
      .catch(() => {});
  }, []);

  if (!montado || !acessoAte) return null;
  const dias = diasAte(acessoAte);
  const acabando = dias <= 7;
  const falta = dias <= 0 ? "vence hoje" : dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`;
  return (
    <Link
      href="/renovar"
      title="Renovar o plano"
      className={`${className} items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ring-1 ${
        acabando
          ? "bg-amber-400/15 text-amber-200 ring-amber-300/50 hover:bg-amber-400/25"
          : "bg-white/5 text-slate-300 ring-white/15 hover:text-white"
      }`}
    >
      Acesso até {dataBr(acessoAte)}
      {acabando && <span className="font-medium">· {falta} · Renovar</span>}
    </Link>
  );
}

export function Titulo({ children, acoes }: { children: React.ReactNode; acoes?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold text-slate-900">{children}</h1>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}
