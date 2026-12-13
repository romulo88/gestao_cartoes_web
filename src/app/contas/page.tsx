"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { ModalTransferir, NOME_TIPO_CONTA } from "@/components/orcamento";
import { Bolinha, Button, Campo, Cartao, EscolhaCor, Erro, Input, InputValor, Modal, proximaCor, Select } from "@/components/ui";
import { atualizarConta, Conta, ContaRequest, criarConta, excluirConta, listarContas, TipoConta } from "@/lib/api";
import { brl, dataBr, hojeIso, lerValor, valorParaInput } from "@/lib/format";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

type Form = {
  nome: string;
  tipo: TipoConta;
  titular: string;
  saldoInicial: string;
  dataSaldoInicial: string;
  padrao: boolean;
  cor: string;
  ativa: boolean;
};

/** Contas bancárias e dinheiro. O saldo é calculado a partir do saldo inicial. */
/** Mesmo teto do backend (ContaService.MAX_POR_USUARIO), ativas e inativas. */
const MAX_CONTAS = 10;

export default function ContasPage() {
  const sessao = useSessaoObrigatoria();
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [editando, setEditando] = useState<Conta | "nova" | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [transferindo, setTransferindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function carregar() {
    listarContas().then(setContas).catch((e) => setErro(e.message));
  }

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao]);

  if (!sessao) return null;

  function abrir(c: Conta | "nova") {
    setErro(null);
    setEditando(c);
    setForm(
      c === "nova"
        ? {
            nome: "",
            tipo: "CORRENTE",
            titular: "",
            saldoInicial: "",
            dataSaldoInicial: hojeIso(),
            padrao: (contas ?? []).length === 0,
            cor: proximaCor((contas ?? []).map((x) => x.cor)),
            ativa: true,
          }
        : {
            nome: c.nome,
            tipo: c.tipo,
            titular: c.titular ?? "",
            saldoInicial: valorParaInput(c.saldoInicial),
            dataSaldoInicial: c.dataSaldoInicial,
            padrao: c.padrao,
            cor: c.cor,
            ativa: c.ativa,
          },
    );
  }

  function fechar() {
    setEditando(null);
    setForm(null);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!form || !editando) return;
    // Saldo inicial pode ser negativo (cheque especial): "-150,00".
    const negativo = form.saldoInicial.trim().startsWith("-");
    const valor = lerValor(form.saldoInicial.replace("-", "") || "0");
    if (valor == null) return setErro("Informe o saldo inicial.");
    const req: ContaRequest = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      titular: form.titular.trim() || null,
      saldoInicial: negativo ? -valor : valor,
      dataSaldoInicial: form.dataSaldoInicial,
      padrao: form.padrao,
      cor: form.cor,
      ativa: form.ativa,
    };
    setSalvando(true);
    setErro(null);
    try {
      if (editando === "nova") await criarConta(req);
      else await atualizarConta(editando.id, req);
      fechar();
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!editando || editando === "nova" || !confirm(`Excluir a conta ${editando.nome}?`)) return;
    try {
      await excluirConta(editando.id);
      fechar();
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível excluir.");
    }
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const total = (contas ?? []).reduce((s, c) => s + c.saldo, 0);

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={
          <>
            <Button variant="secondary" onClick={() => setTransferindo(true)}>
              ⇄ Transferir
            </Button>
            <Button onClick={() => abrir("nova")} disabled={(contas?.length ?? 0) >= MAX_CONTAS}>
              + Nova conta
            </Button>
          </>
        }
      >
        Bancos
      </Titulo>
      {!editando && <Erro mensagem={erro} />}

      {contas && contas.length === 0 && (
        <Cartao>
          <p className="text-sm text-slate-600">
            Cadastre cada conta (banco, poupança, dinheiro na carteira) com o <strong>saldo de hoje</strong>. A partir daí o saldo é
            calculado com o que você paga, recebe e transfere. Se divergir do banco, use <strong>Ajustar saldo</strong> no extrato.
          </p>
        </Cartao>
      )}

      {contas && contas.length > 0 && (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-slate-500">
            Saldo somado: <strong className="text-slate-900">{brl(total)}</strong>
          </p>
          {/* Teto sempre visível (inativas contam): no limite, o aviso diz o que fazer. */}
          <p className={`text-xs ${contas.length >= MAX_CONTAS ? "text-amber-700" : "text-slate-400"}`}>
            {contas.length} de {MAX_CONTAS} contas
            {contas.length >= MAX_CONTAS && " - limite atingido. Exclua alguma ou reaproveite uma que não usa mais."}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {contas?.map((c) => (
          <Cartao key={c.id} className={`h-full ${c.ativa ? "" : "opacity-60"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                <Bolinha cor={c.cor} className="h-3 w-3" /> <span className="truncate">{c.nome}</span>
              </span>
              <span className="flex shrink-0 gap-1">
                {c.padrao && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">Padrão</span>}
                {!c.ativa && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">Inativa</span>}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{[NOME_TIPO_CONTA[c.tipo], c.titular].filter(Boolean).join(" · ")}</p>
            <p className={`mt-3 text-xl font-semibold ${c.saldo < 0 ? "text-red-700" : "text-slate-900"}`}>{brl(c.saldo)}</p>
            <p className="text-xs text-slate-400">
              desde {dataBr(c.dataSaldoInicial)} (inicial {brl(c.saldoInicial)})
            </p>
            <div className="mt-3 flex gap-2">
              <Link href={`/extrato?conta=${c.id}`} className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-900 hover:bg-slate-50">
                Extrato
              </Link>
              <button onClick={() => abrir(c)} className="rounded-full px-3 py-1 text-xs text-slate-600 hover:bg-slate-100">
                Editar
              </button>
            </div>
          </Cartao>
        ))}
      </div>

      <Modal titulo={editando === "nova" ? "Nova conta" : "Editar conta"} aberto={!!form} onFechar={fechar}>
        {form && (
          <form onSubmit={salvar} className="space-y-4">
            <Campo label="Nome">
              <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} required maxLength={60} placeholder="Ex.: Nubank, Itaú, Carteira" autoFocus />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo label="Tipo">
                <Select value={form.tipo} onChange={(e) => set("tipo", e.target.value as TipoConta)}>
                  {(Object.keys(NOME_TIPO_CONTA) as TipoConta[]).map((t) => (
                    <option key={t} value={t}>
                      {NOME_TIPO_CONTA[t]}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo label="Titular (opcional)">
                <Input value={form.titular} onChange={(e) => set("titular", e.target.value)} maxLength={60} placeholder="Ex.: Esposa" />
              </Campo>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo label="Saldo inicial (R$)" dica="Negativo: toque no +">
                <InputValor value={form.saldoInicial} onChange={(v) => set("saldoInicial", v)} permitirNegativo required />
              </Campo>
              <Campo label="Saldo em" dica="O que vier antes não conta">
                <Input type="date" value={form.dataSaldoInicial} onChange={(e) => set("dataSaldoInicial", e.target.value)} required />
              </Campo>
            </div>
            <Campo label="Cor">
              <EscolhaCor valor={form.cor} onChange={(c) => set("cor", c)} />
            </Campo>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.padrao} onChange={(e) => set("padrao", e.target.checked)} className="h-4 w-4 accent-slate-900" />
              Conta padrão (já vem escolhida nos pagamentos e no Pix/débito)
            </label>
            {editando !== "nova" && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.ativa} onChange={(e) => set("ativa", e.target.checked)} className="h-4 w-4 accent-slate-900" />
                Conta ativa (inativa some das escolhas, mas o histórico fica)
              </label>
            )}
            <Erro mensagem={erro} />
            <div className="flex items-center justify-between gap-2 pt-1">
              {editando !== "nova" ? (
                <Button type="button" variant="danger" onClick={excluir}>
                  Excluir
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={fechar}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={salvando}>
                  {salvando ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {transferindo && contas && (
        <ModalTransferir
          contas={contas}
          onFechar={() => setTransferindo(false)}
          onSalvo={() => {
            setTransferindo(false);
            carregar();
          }}
        />
      )}
    </AppShell>
  );
}
