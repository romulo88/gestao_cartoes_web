"use client";

import { FormEvent, useState } from "react";
import { IconeAcao } from "@/components/rotulo-acao";
import { SeletorCategoria } from "@/components/seletor-categoria";
import { Button, Campo, Erro, Input, InputValor, Modal, Select } from "@/components/ui";
import {
  atualizarMovimento,
  Categoria,
  Conta,
  criarContaFixa,
  criarMovimento,
  excluirMovimento,
  Movimento,
  MovimentoRequest,
  Situacao,
  TipoMovimento,
  transferir,
} from "@/lib/api";
import { brl, dataBr, diaMes, hojeIso, lerValor, valorParaInput } from "@/lib/format";

export const NOME_TIPO_CONTA = { CORRENTE: "Conta corrente", POUPANCA: "Poupança", DINHEIRO: "Carteira", INVESTIMENTO: "Investimento" } as const;

/** Situação com ícone + texto (nunca só a cor). */
export function ChipSituacao({ situacao, pagoEm, receita }: { situacao: Situacao; pagoEm?: string | null; receita?: boolean }) {
  const estilos: Record<Situacao, { classe: string; texto: string }> = {
    PAGO: { classe: "bg-emerald-50 text-emerald-800", texto: `✓ ${receita ? "Recebido" : "Pago"}${pagoEm ? ` ${diaMes(pagoEm)}` : ""}` },
    PENDENTE: { classe: "bg-slate-100 text-slate-600", texto: "○ Pendente" },
    ATRASADO: { classe: "bg-red-50 text-red-700", texto: "⚠ Atrasado" },
    ANTERIOR: { classe: "bg-slate-100 text-slate-500", texto: "Venceu" },
  };
  const s = estilos[situacao];
  if (situacao === "PAGO" && pagoEm && pagoEm > hojeIso()) {
    // Avulso com data futura: ainda não entrou no saldo.
    return (
      <span className="inline-flex whitespace-nowrap rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
        ◷ <span className="ml-1 hidden sm:inline">Agendado</span>&nbsp;{diaMes(pagoEm)}
      </span>
    );
  }
  if (situacao === "PAGO" && pagoEm) {
    // No celular só "✓ 05/11": a palavra roubava a largura da descrição.
    return (
      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${s.classe}`}>
        ✓ <span className="ml-1 hidden sm:inline">{receita ? "Recebido" : "Pago"}</span>&nbsp;{diaMes(pagoEm)}
      </span>
    );
  }
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${s.classe}`}>{s.texto}</span>;
}

/** Select de conta (só ativas, mais a já escolhida). Sem contas = aviso. */
export function SelectConta({
  contas,
  valor,
  onChange,
  vazio,
}: {
  contas: Conta[];
  valor: number | "";
  onChange: (id: number | "") => void;
  /** Texto da opção vazia (sem ela, a escolha é obrigatória). */
  vazio?: string;
}) {
  return (
    <Select value={valor} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}>
      {vazio !== undefined && <option value="">{vazio}</option>}
      {contas
        .filter((c) => c.ativa || c.id === valor)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
            {c.padrao ? " (padrão)" : ""}
          </option>
        ))}
    </Select>
  );
}

/** "Paguei"/"Recebi": data (hoje), valor (corrigível) e conta (pré-selecionada). */
export function ModalPagar({
  titulo,
  valorSugerido,
  contaSugerida,
  contas,
  onFechar,
  onConfirmar,
}: {
  titulo: string;
  valorSugerido: number;
  contaSugerida: number | null;
  contas: Conta[];
  onFechar: () => void;
  onConfirmar: (p: { data: string; valor: number; contaId: number }) => Promise<void>;
}) {
  const padrao = contas.find((c) => c.padrao)?.id ?? contas[0]?.id ?? "";
  const [data, setData] = useState(hojeIso());
  const [valor, setValor] = useState(valorParaInput(valorSugerido));
  const [contaId, setContaId] = useState<number | "">(contaSugerida ?? padrao);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    const v = lerValor(valor);
    if (!v || v <= 0) return setErro("Informe um valor válido.");
    if (contaId === "") return setErro("Escolha a conta.");
    setSalvando(true);
    setErro(null);
    try {
      await onConfirmar({ data, valor: v, contaId });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível registrar.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={titulo} aberto onFechar={onFechar}>
      {contas.length === 0 ? (
        <p className="text-sm text-slate-600">Cadastre uma conta primeiro, na tela Bancos.</p>
      ) : (
        <form onSubmit={confirmar} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Data do pagamento">
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </Campo>
            <Campo label="Valor (R$)">
              <InputValor value={valor} onChange={setValor} required />
            </Campo>
          </div>
          <Campo label="Conta">
            <SelectConta contas={contas} valor={contaId} onChange={setContaId} />
          </Campo>
          <Erro mensagem={erro} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando..." : "Confirmar"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function ModalTransferir({ contas, onFechar, onSalvo }: { contas: Conta[]; onFechar: () => void; onSalvo: () => void }) {
  const ativas = contas.filter((c) => c.ativa);
  const [origem, setOrigem] = useState<number | "">(ativas.find((c) => c.padrao)?.id ?? ativas[0]?.id ?? "");
  const [destino, setDestino] = useState<number | "">(ativas.find((c) => !c.padrao)?.id ?? "");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeIso());
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const v = lerValor(valor);
    if (origem === "" || destino === "") return setErro("Escolha as duas contas.");
    if (origem === destino) return setErro("Escolha contas diferentes.");
    if (!v || v <= 0) return setErro("Informe um valor válido.");
    setSalvando(true);
    setErro(null);
    try {
      await transferir({ contaOrigemId: origem, contaDestinoId: destino, valor: v, data, descricao: descricao.trim() || null });
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível transferir.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Transferir entre contas" icone={<IconeAcao acao="transferir" />} aberto onFechar={onFechar}>
      {ativas.length < 2 ? (
        <p className="text-sm text-slate-600">É preciso ter pelo menos duas contas ativas (tela Bancos).</p>
      ) : (
        <form onSubmit={salvar} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="De">
              <SelectConta contas={ativas} valor={origem} onChange={setOrigem} />
            </Campo>
            <Campo label="Para">
              <SelectConta contas={ativas} valor={destino} onChange={setDestino} vazio="Escolha" />
            </Campo>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Valor (R$)">
              <InputValor value={valor} onChange={setValor} required autoFocus />
            </Campo>
            <Campo label="Data">
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </Campo>
          </div>
          <Campo label="Descrição (opcional)" dica="Não conta como receita nem despesa">
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={160} placeholder="Ex.: Aporte na poupança" />
          </Campo>
          <Erro mensagem={erro} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando..." : "Transferir"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/**
 * Nova receita/despesa (ou edição). Avulsa entra no saldo na própria data (data futura =
 * agendada); "Repetir todo mês" vira conta fixa, cujos meses esperam o "Paguei"/"Recebi".
 */
export function FormMovimento({
  tipo,
  movimento,
  contas,
  categorias,
  mesSugerido,
  onFechar,
  onSalvo,
  onCategoriaCriada,
  modo,
}: {
  tipo: TipoMovimento;
  movimento: Movimento | null;
  contas: Conta[];
  categorias: Categoria[];
  /** Mês aberto na tela: o vencimento sugerido cai nele. */
  mesSugerido: string;
  onFechar: () => void;
  onSalvo: () => void;
  onCategoriaCriada: () => void;
  /** Atalho do painel que já decide o tipo (sem a caixa "Repetir todo mês"): "debito" = Pix/débito
   * avulso, sai da conta na hora; "mensal" = conta fixa (aluguel, escola), espera o "Paguei". */
  modo?: "debito" | "mensal";
}) {
  const receita = tipo === "RECEITA";
  const hoje = hojeIso();
  const padrao = contas.find((c) => c.padrao)?.id ?? "";
  const [descricao, setDescricao] = useState(movimento?.descricao ?? "");
  const [valor, setValor] = useState(movimento ? valorParaInput(movimento.valor) : "");
  const [vencimento, setVencimento] = useState(movimento?.vencimento ?? (hoje.startsWith(mesSugerido) ? hoje : `${mesSugerido}-01`));
  const [categoriaId, setCategoriaId] = useState<number | "">(movimento?.categoria?.id ?? "");
  const [contaId, setContaId] = useState<number | "">(movimento?.conta?.id ?? padrao);
  const [repetir, setRepetir] = useState(modo === "mensal");
  // Avulso (Pix, débito, depósito) entra no saldo na própria data - sem "Paguei"/"Recebi".
  // Só conta fixa (nova com "Repetir" ou um mês dela) tem vencimento e espera a confirmação.
  const avulso = movimento ? movimento.recorrenteId == null : !repetir;
  const [observacao, setObservacao] = useState(movimento?.observacao ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const v = lerValor(valor);
    if (!v || v <= 0) return setErro("Informe um valor válido.");
    if (avulso && contaId === "") return setErro("Escolha a conta (ou cadastre uma em Bancos).");
    setSalvando(true);
    setErro(null);
    try {
      if (!movimento && repetir) {
        // Conta fixa: começa no mês do vencimento, no mesmo dia, todo mês.
        await criarContaFixa({
          tipo,
          descricao: descricao.trim(),
          categoriaId: categoriaId === "" ? null : categoriaId,
          valor: v,
          diaVencimento: Number(vencimento.slice(8, 10)),
          contaId: contaId === "" ? null : contaId,
          inicio: vencimento.slice(0, 7),
          fim: null,
          ativa: true,
        });
      } else {
        const req: MovimentoRequest = {
          tipo,
          descricao: descricao.trim(),
          categoriaId: categoriaId === "" ? null : categoriaId,
          valor: v,
          vencimento,
          contaId: contaId === "" ? null : contaId,
          // Avulso: o backend usa a própria data. Mês de conta fixa: mantém o que estava.
          pagoEm: avulso ? vencimento : (movimento?.pagoEm ?? null),
          observacao: observacao.trim() || null,
        };
        if (movimento) await atualizarMovimento(movimento.id, req);
        else await criarMovimento(req);
      }
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!movimento) return;
    const fixa = movimento.recorrenteId != null ? " Só este mês: a conta fixa continua nos próximos." : "";
    if (!confirm(`Excluir "${movimento.descricao}" de ${dataBr(movimento.vencimento)}?${fixa}`)) return;
    setSalvando(true);
    try {
      await excluirMovimento(movimento.id);
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível excluir.");
      setSalvando(false);
    }
  }

  const titulo =
    modo === "debito" ? "Débito / Pix" : modo === "mensal" ? "Nova despesa mensal" : `${movimento ? "Editar" : "Nova"} ${receita ? "receita" : "despesa"}`;
  return (
    <Modal titulo={titulo} icone={<IconeAcao acao={receita ? "entrada" : "saida"} />} aberto onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <Campo label="Descrição">
          <Input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            required
            maxLength={160}
            placeholder={receita ? "Ex.: Salário, Freela" : modo === "debito" ? "Ex.: Mercado, Farmácia, Pix pro João" : "Ex.: Aluguel, Luz, Escola"}
            autoFocus
          />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Valor (R$)">
            <InputValor value={valor} onChange={setValor} required />
          </Campo>
          <Campo label={avulso ? "Data" : "Vencimento"}>
            <Input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Categoria">
            <SeletorCategoria
              valor={categoriaId}
              categorias={categorias}
              tipo={receita ? "RECEITA" : "DESPESA"}
              onChange={setCategoriaId}
              onCriada={onCategoriaCriada}
            />
          </Campo>
          <Campo label="Conta">
            <SelectConta contas={contas} valor={contaId} onChange={setContaId} vazio={contas.length ? "Conta padrão" : "Sem contas"} />
          </Campo>
        </div>
        {movimento?.recorrenteId != null && (
          <p className="text-xs text-slate-500">Conta fixa: mudar aqui vale só para este mês. Para todos, edite em Contas fixas.</p>
        )}
        {!movimento && !modo && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} className="h-4 w-4 accent-slate-900" />
            Repetir todo mês (conta fixa, no dia {Number(vencimento.slice(8, 10)) || "do vencimento"})
          </label>
        )}
        <p className="text-xs text-slate-500">
          {avulso
            ? vencimento > hoje
              ? `Agendado: entra no saldo da conta em ${dataBr(vencimento)}.`
              : receita
                ? "Entra no saldo da conta na hora."
                : "Sai do saldo da conta na hora."
            : modo === "mensal"
              ? `Repete todo mês no dia ${Number(vencimento.slice(8, 10)) || "do vencimento"}. Cada mês fica pendente até você marcar “Paguei” (em Meu mês) - aí sai da conta.`
              : `Fica pendente até você marcar “${receita ? "Recebi" : "Paguei"}” no dia.`}
        </p>
        {!repetir && (
          <Campo label="Observação (opcional)">
            <Input value={observacao} onChange={(e) => setObservacao(e.target.value)} maxLength={500} />
          </Campo>
        )}
        <Erro mensagem={erro} />
        <div className="flex items-center justify-between gap-2 pt-1">
          {movimento ? (
            <Button type="button" variant="danger" onClick={excluir} disabled={salvando}>
              Excluir
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/** Valor com sinal: entrada verde, saída padrão. */
export function ValorComSinal({ valor }: { valor: number }) {
  return <span className={valor >= 0 ? "text-emerald-700" : "text-slate-900"}>{`${valor >= 0 ? "+" : "−"} ${brl(Math.abs(valor))}`}</span>;
}
