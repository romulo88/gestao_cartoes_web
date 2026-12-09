"use client";

import { FormEvent, useEffect, useState } from "react";
import { AppShell, Titulo } from "@/components/app-shell";
import { Bolinha, Button, Campo, Cartao, EscolhaCor, Erro, Input, InputValor, Modal, proximaCor, Select } from "@/components/ui";
import { atualizarCategoria, Categoria, criarCategoria, excluirCategoria, listarCategorias, TipoCategoria } from "@/lib/api";
import { brl, lerValor, valorParaInput } from "@/lib/format";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/** Despesa: compras de cartão, recorrências e despesas de conta. Receita: só receitas. */
/** Mesmo teto do backend (CategoriaService.MAX_DESPESA / MAX_RECEITA): poucas categorias, para
 * não ficar granular demais. */
const MAXIMO: Record<TipoCategoria, number> = { DESPESA: 15, RECEITA: 6 };

export default function CategoriasPage() {
  const sessao = useSessaoObrigatoria();
  const [lista, setLista] = useState<Categoria[] | null>(null);
  const [editando, setEditando] = useState<Categoria | "nova" | null>(null);
  const [tipo, setTipo] = useState<TipoCategoria>("DESPESA");
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("");
  const [limite, setLimite] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  function carregar() {
    listarCategorias().then(setLista).catch((e) => setErro(e.message));
  }

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao]);

  if (!sessao) return null;

  function abrir(c: Categoria | "nova", tipoNova: TipoCategoria = "DESPESA") {
    setErro(null);
    setEditando(c);
    setTipo(c === "nova" ? tipoNova : c.tipo);
    setNome(c === "nova" ? "" : c.nome);
    setCor(c === "nova" ? proximaCor((lista ?? []).map((x) => x.cor)) : c.cor);
    setLimite(c === "nova" ? "" : valorParaInput(c.limiteMensal));
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!editando) return;
    const req = { nome: nome.trim(), cor, limiteMensal: tipo === "DESPESA" && limite.trim() ? lerValor(limite) : null, tipo };
    try {
      if (editando === "nova") await criarCategoria(req);
      else await atualizarCategoria(editando.id, req);
      setEditando(null);
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  }

  async function excluir() {
    if (!editando || editando === "nova") return;
    const aviso = editando.tipo === "RECEITA" ? "As receitas dela ficam sem categoria." : "As compras e despesas dela ficam sem categoria.";
    if (!confirm(`Excluir a categoria ${editando.nome}? ${aviso}`)) return;
    try {
      await excluirCategoria(editando.id);
      setEditando(null);
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível excluir.");
    }
  }

  const noLimite = (t: TipoCategoria) => (lista ?? []).filter((c) => c.tipo === t).length >= MAXIMO[t];

  const secao = (t: TipoCategoria, titulo: string, dica: string) => {
    const doTipo = (lista ?? []).filter((c) => c.tipo === t);
    const cheio = noLimite(t);
    return (
      <section className="mb-6">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            {titulo} <span className={`text-xs font-normal ${cheio ? "text-amber-700" : "text-slate-400"}`}>{doTipo.length} de {MAXIMO[t]}</span>
          </h2>
          {!cheio && (
            <button onClick={() => abrir("nova", t)} className="text-xs text-blue-600 hover:underline">
              + Nova
            </button>
          )}
        </div>
        <p className="mb-3 text-xs text-slate-500">{dica}</p>
        {cheio && (
          <p className="mb-3 text-xs text-amber-700">Limite atingido. Exclua ou reaproveite alguma para criar outra.</p>
        )}
        <Cartao className="!p-0">
          <ul className="divide-y divide-slate-100">
            {doTipo.map((c) => (
              <li key={c.id}>
                <button onClick={() => abrir(c)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
                  <span className="flex items-center gap-2.5 text-sm text-slate-900">
                    <Bolinha cor={c.cor} className="h-3 w-3" /> {c.nome}
                  </span>
                  {t === "DESPESA" && (
                    <span className="text-sm text-slate-500">{c.limiteMensal != null ? `limite ${brl(c.limiteMensal)}/mês` : "sem limite"}</span>
                  )}
                </button>
              </li>
            ))}
            {doTipo.length === 0 && <li className="px-5 py-3 text-sm text-slate-400">Nenhuma ainda.</li>}
          </ul>
        </Cartao>
      </section>
    );
  };

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={
          // Abre como despesa; com despesas no limite, abre como receita (se couber).
          <Button
            onClick={() => abrir("nova", noLimite("DESPESA") ? "RECEITA" : "DESPESA")}
            disabled={noLimite("DESPESA") && noLimite("RECEITA")}
          >
            + Nova categoria
          </Button>
        }
      >
        Categorias
      </Titulo>
      {lista && (
        <div className="grid gap-x-6 lg:grid-cols-2">
          {secao(
            "DESPESA",
            "Despesas",
            "Compras de cartão e despesas de conta. O limite mensal é comparado com o que cai em cada fatura - o painel avisa quando passa.",
          )}
          {secao("RECEITA", "Receitas", "Salário, extras, rendimentos... Usadas só nas receitas do orçamento.")}
        </div>
      )}

      <Modal titulo={editando === "nova" ? "Nova categoria" : "Editar categoria"} aberto={!!editando} onFechar={() => setEditando(null)}>
        <form onSubmit={salvar} className="space-y-4">
          {editando === "nova" && (
            <Campo label="Tipo">
              <Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCategoria)}>
                <option value="DESPESA">Despesa</option>
                <option value="RECEITA">Receita</option>
              </Select>
            </Campo>
          )}
          <Campo label="Nome">
            <Input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={60} autoFocus />
          </Campo>
          {tipo === "DESPESA" && (
            <Campo label="Limite mensal (opcional)">
              <InputValor value={limite} onChange={setLimite} />
            </Campo>
          )}
          <Campo label="Cor">
            <EscolhaCor valor={cor} onChange={setCor} />
          </Campo>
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
              <Button type="button" variant="secondary" onClick={() => setEditando(null)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar</Button>
            </div>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
