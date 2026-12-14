"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button, Campo, Erro, Input, Modal, Select } from "@/components/ui";
import {
  Cartao,
  Categoria,
  criarComprasEmLote,
  lerFaturaPdf,
  listarCategorias,
  pdfPedeSenha,
  PreviaImportacao,
} from "@/lib/api";
import { brl, dataBr, mesCurto, somarMeses } from "@/lib/format";

type Linha = PreviaImportacao["itens"][number] & { marcada: boolean };

/**
 * Importar a fatura passada em PDF: a IA lê os lançamentos, a pessoa revisa (marca, troca a
 * categoria, confere o mês da fatura) e as compras marcadas são criadas de uma vez. Cada linha
 * "03/10 de R$ 100" vira a compra inteira (10x de R$ 100, 1ª fatura 2 meses antes), então as
 * parcelas seguintes já aparecem nas próximas faturas.
 *
 * Montado só enquanto está aberto (a página renderiza condicionalmente): cada abertura começa do zero.
 */
export function ImportarFatura({
  cartoes,
  onFechar,
  onImportou,
}: {
  cartoes: Cartao[];
  onFechar: () => void;
  onImportou: () => void;
}) {
  const ativos = useMemo(() => cartoes.filter((c) => c.ativo), [cartoes]);
  const [cartaoId, setCartaoId] = useState<number | "">(() => (ativos.length === 1 ? ativos[0].id : ""));
  const [arquivo, setArquivo] = useState<File | null>(null);
  /** Só aparece depois que o servidor diz que o PDF tem senha; é enviada junto e não fica guardada. */
  const [pedeSenha, setPedeSenha] = useState(false);
  const [senha, setSenha] = useState("");
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [previa, setPrevia] = useState<PreviaImportacao | null>(null);
  const [competencia, setCompetencia] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [criadas, setCriadas] = useState<number | null>(null);

  useEffect(() => {
    listarCategorias()
      .then((cs) => setCategorias(cs.filter((c) => c.tipo === "DESPESA")))
      .catch(() => setCategorias([]));
  }, []);

  async function ler(e: FormEvent) {
    e.preventDefault();
    if (cartaoId === "" || !arquivo) return;
    setErro(null);
    setLendo(true);
    try {
      const p = await lerFaturaPdf(cartaoId, arquivo, pedeSenha ? senha : undefined);
      setPrevia(p);
      setCompetencia(p.competencia);
      setLinhas(p.itens.map((i) => ({ ...i, marcada: i.selecionada })));
      setSenha("");
    } catch (err) {
      if (pdfPedeSenha(err)) setPedeSenha(true);
      setErro(err instanceof Error ? err.message : "Não deu para ler a fatura");
    } finally {
      setLendo(false);
    }
  }

  async function cadastrar() {
    if (cartaoId === "") return;
    const escolhidas = linhas.filter((l) => l.marcada);
    if (escolhidas.length === 0) return;
    setErro(null);
    setSalvando(true);
    try {
      const r = await criarComprasEmLote(
        escolhidas.map((l) => ({
          cartaoId,
          categoriaId: l.categoriaId,
          descricao: l.descricao,
          valorTotal: l.valorTotal,
          qtdParcelas: l.totalParcelas,
          dataCompra: l.dataCompra,
          primeiraFatura: somarMeses(competencia, -(l.parcelaAtual - 1)),
          observacao: `Importada da fatura ${mesCurto(competencia)}`,
          fixa: false,
        })),
      );
      setCriadas(r.criadas);
      onImportou();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não deu para cadastrar as compras");
    } finally {
      setSalvando(false);
    }
  }

  function alterar(i: number, mudanca: Partial<Linha>) {
    setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...mudanca } : l)));
  }

  const visiveis = linhas.map((l, i) => ({ l, i })).filter(({ l }) => mostrarTodas || l.aVencer);
  const marcadas = linhas.filter((l) => l.marcada);
  const ocultas = linhas.length - linhas.filter((l) => l.aVencer).length;

  return (
    <Modal
      titulo="Importar fatura em PDF"
      aberto
      onFechar={onFechar}
      largo
      aoLadoDoTitulo={
        <span className="rounded-md bg-amber-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900 ring-1 ring-amber-300">
          ⚠ A fatura será descartada após a importação das compras
        </span>
      }
    >
      {criadas !== null ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {criadas === 1 ? "1 compra cadastrada" : `${criadas} compras cadastradas`}. As parcelas que faltam já aparecem nas próximas
            faturas e no limite do cartão.
          </p>
          <p className="text-sm text-slate-600">
            Para fechar o cadastro inicial, lance só as compras feitas depois dessa fatura (as da fatura que está aberta).
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Link href="/lancamentos" className="rounded-full border border-slate-300 px-6 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50">
              Ver em Gastos
            </Link>
            <Button type="button" onClick={onFechar}>
              Fechar
            </Button>
          </div>
        </div>
      ) : !previa ? (
        <form onSubmit={ler} className="space-y-4">
          <p className="text-sm text-slate-600">
            Envie o PDF da <strong>última fatura fechada</strong>. O sistema lê os lançamentos e monta a lista de compras para você
            conferir antes de gravar. Cada compra parcelada entra inteira, com as parcelas que ainda faltam.
          </p>
          <Campo label="Cartão da fatura">
            <Select value={cartaoId} onChange={(e) => setCartaoId(e.target.value ? Number(e.target.value) : "")} required>
              <option value="">Escolha o cartão</option>
              {ativos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Campo>
          <Campo label="PDF da fatura" dica="Até 8MB. Se tiver senha, o sistema pede em seguida.">
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                setArquivo(e.target.files?.[0] ?? null);
                setPedeSenha(false);
                setSenha("");
                setErro(null);
              }}
              required
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-full file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
            />
          </Campo>
          {pedeSenha && (
            <Campo label="Senha do PDF" dica="A mesma que o banco pede para abrir a fatura (muitos usam os primeiros dígitos do CPF). Não fica guardada.">
              <Input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete="off"
                autoFocus
                required
              />
            </Campo>
          )}
          <p className="text-xs text-slate-400">
            O PDF é usado só para ler os lançamentos e não fica guardado no sistema.{" "}
            <Link href="/privacidade" target="_blank" className="underline hover:text-blue-600">
              Saiba mais
            </Link>
          </p>
          <Erro mensagem={erro} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onFechar} disabled={lendo}>
              Cancelar
            </Button>
            <Button type="submit" disabled={lendo || cartaoId === "" || !arquivo}>
              {lendo ? "Lendo a fatura..." : "Ler fatura"}
            </Button>
          </div>
          {lendo && <p className="text-right text-xs text-slate-400">Pode levar até um minuto.</p>}
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Campo
              label="Fatura de"
              dica={previa.competenciaDetectada ? (previa.vencimento ? `vence ${dataBr(previa.vencimento)}` : undefined) : "Não achei o vencimento no PDF: confira o mês."}
            >
              <Select value={competencia} onChange={(e) => setCompetencia(e.target.value)} className="!w-auto">
                {[-3, -2, -1, 0, 1, 2].map((d) => {
                  const m = somarMeses(previa.competencia, d);
                  return (
                    <option key={m} value={m}>
                      {mesCurto(m)}
                    </option>
                  );
                })}
              </Select>
            </Campo>
            <p className="text-xs text-slate-500">
              {linhas.length} lançamentos lidos · {linhas.filter((l) => l.aVencer).length} parcelados a vencer
              {linhas.some((l) => l.duplicada) && ` · ${linhas.filter((l) => l.duplicada).length} parecem já cadastrados`}
              {previa.creditosIgnorados > 0 && ` · ${previa.creditosIgnorados} pagamentos/estornos ignorados`}
            </p>
          </div>

          {linhas.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">Nenhum lançamento encontrado neste PDF.</p>
          ) : (
            <>
              {ocultas > 0 && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={mostrarTodas} onChange={(e) => setMostrarTodas(e.target.checked)} />
                  Mostrar também à vista e últimas parcelas ({ocultas}) - já pagos, só servem de histórico
                </label>
              )}
              <ul className="max-h-[45dvh] divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                {visiveis.length === 0 && (
                  <li className="px-4 py-3 text-sm text-slate-500">Nenhuma compra parcelada a vencer nesta fatura.</li>
                )}
                {visiveis.map(({ l, i }) => (
                  <li key={i} className={`flex gap-3 px-3 py-3 ${l.marcada ? "" : "opacity-60"}`}>
                    <input
                      type="checkbox"
                      checked={l.marcada}
                      onChange={(e) => alterar(i, { marcada: e.target.checked })}
                      className="mt-1 h-4 w-4 shrink-0"
                      aria-label={`Importar ${l.descricao}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="min-w-0 truncate text-sm font-medium text-slate-900">{l.descricao}</span>
                        <span className="text-sm tabular-nums text-slate-900">{brl(l.valorParcela)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {dataBr(l.dataCompra)} ·{" "}
                        {l.totalParcelas > 1
                          ? `parcela ${l.parcelaAtual}/${l.totalParcelas} → ${l.totalParcelas}x, total ${brl(l.valorTotal)}`
                          : "à vista"}
                        {l.aVencer && ` · faltam ${l.totalParcelas - l.parcelaAtual}`}
                      </p>
                      {l.duplicada && (
                        <p className="mt-1 text-xs text-amber-700">Parece já cadastrada neste cartão (mesmo valor e parcelas).</p>
                      )}
                      <Select
                        value={l.categoriaId ?? ""}
                        onChange={(e) => alterar(i, { categoriaId: e.target.value ? Number(e.target.value) : null })}
                        className="mt-2 !py-1.5"
                        aria-label="Categoria"
                      >
                        <option value="">Sem categoria</option>
                        {categorias.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nome}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          <Erro mensagem={erro} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setPrevia(null);
                setErro(null);
              }}
              disabled={salvando}
            >
              Voltar
            </Button>
            <Button type="button" onClick={cadastrar} disabled={salvando || marcadas.length === 0}>
              {salvando
                ? "Cadastrando..."
                : marcadas.length === 1
                  ? "Cadastrar 1 compra"
                  : `Cadastrar ${marcadas.length} compras`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
