"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IconeConfig, IconeMarca, IconeSair } from "@/components/icones";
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
  { href: "/lancamentos", label: "Gastos" },
  { href: "/faturas", label: "Faturas" },
  { href: "/orcamento", label: "Meu mês" },
  { href: "/cartoes", label: "Cartões" },
  { href: "/contas", label: "Bancos" },
  { href: "/recorrentes", label: "Assinaturas" },
  { href: "/categorias", label: "Categorias" },
];

/** Só para o dono do sistema (a API confere de novo: 403 para os demais). */
const ITEM_ADMIN = { href: "/admin", label: "Administração" };

/** Ícones de traço da barra de baixo do celular. */
const ICONES_BARRA: Record<string, ReactNode> = {
  "/painel": <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  "/lancamentos": <path d="M4 6h16M4 12h16M4 18h10" />,
  "/orcamento": (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  "/cartoes": (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </>
  ),
  mais: (
    <>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </>
  ),
};
/** Os 4 mais usados ficam na barra; o resto vai para "Mais". */
const NA_BARRA = ["/painel", "/lancamentos", "/orcamento", "/cartoes"];

function ativoEm(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

function IconeBarra({ chave }: { chave: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONES_BARRA[chave]}
    </svg>
  );
}

/**
 * Celular (< 640px): barra fixa embaixo, ao alcance do polegar, no lugar do menu do topo que
 * cortava na lateral. "Mais" abre uma folha com as outras telas, Minha conta e Sair.
 */
function BarraCelular({ itens, pathname, onSair }: { itens: { href: string; label: string }[]; pathname: string; onSair: () => void }) {
  const [aberto, setAberto] = useState(false);
  // Fecha a folha ao trocar de tela (ajuste durante o render, sem efeito).
  const [rota, setRota] = useState(pathname);
  if (rota !== pathname) {
    setRota(pathname);
    setAberto(false);
  }
  const fixos = NA_BARRA.map((h) => itens.find((i) => i.href === h)!).filter(Boolean);
  const outros = itens.filter((i) => !NA_BARRA.includes(i.href));
  const maisAtivo = outros.some((i) => ativoEm(pathname, i.href)) || ativoEm(pathname, "/conta");
  const classe = (ativo: boolean) =>
    `flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] ${ativo ? "font-semibold text-slate-900" : "text-slate-500"}`;
  return (
    <>
      {aberto && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 sm:hidden" onClick={() => setAberto(false)}>
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-2 gap-2">
              {outros.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  className={`rounded-xl px-4 py-3 text-sm ${ativoEm(pathname, i.href) ? "bg-slate-900 font-medium text-white" : "bg-slate-100 text-slate-800"}`}
                >
                  {i.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <Link href="/conta" className="flex items-center gap-1.5 text-slate-700">
                <IconeConfig className="h-4 w-4" /> Minha conta
              </Link>
              <button onClick={onSair} className="flex shrink-0 items-center gap-1 text-slate-700">
                <IconeSair className="h-4 w-4" /> Sair
              </button>
            </div>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        {fixos.map((i) => (
          <Link key={i.href} href={i.href} className={classe(ativoEm(pathname, i.href))} aria-current={ativoEm(pathname, i.href) ? "page" : undefined}>
            <IconeBarra chave={i.href} />
            {i.label}
          </Link>
        ))}
        <button onClick={() => setAberto((a) => !a)} className={classe(maisAtivo || aberto)} aria-expanded={aberto}>
          <IconeBarra chave="mais" />
          Mais
        </button>
      </nav>
    </>
  );
}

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
            <nav className="hidden items-center sm:flex sm:w-auto sm:border-l sm:border-blue-300/50 sm:pl-3">
              {itens.map((item, i) => {
                const ativo = ativoEm(pathname, item.href);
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
            {/* Sem nome nem e-mail: a tela mostra valores e não deve dizer de quem são. */}
            <Link href="/conta" className="-m-2 p-2 text-slate-300 hover:text-white" title="Minha conta" aria-label="Minha conta">
              <IconeConfig className="h-[18px] w-[18px]" />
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
      {/* No celular, folga embaixo para a barra fixa não cobrir o fim da página. */}
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-28 sm:px-6 sm:pb-8">{children}</main>
      <BarraCelular itens={itens} pathname={pathname} onSair={sair} />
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
