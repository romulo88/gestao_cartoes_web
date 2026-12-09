"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { FormCompra } from "@/components/form-compra";
import { FormMovimento, ModalTransferir } from "@/components/orcamento";
import { PainelVisao } from "@/components/painel-visao";
import { SeletorMes } from "@/components/seletor-mes";
import { Button, Cartao, Erro } from "@/components/ui";
import {
  Atividade,
  atividadesRecentes,
  Conta,
  dashboard,
  Dashboard,
  faturaAtual,
  faturasDoMes,
  FaturasDoMes,
  listarContas,
  Movimento,
  ProximoMesPainel,
  receitasDespesas,
  ReceitasDespesasMes,
  orcamentoDoPainel,
  TipoMovimento,
} from "@/lib/api";
import { mesAtual } from "@/lib/format";
import { useDadosBase } from "@/lib/use-dados-base";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

export default function PainelPage() {
  const sessao = useSessaoObrigatoria();
  const { cartoes, categorias, carregado, recarregar } = useDadosBase(!!sessao);
  // Abre na fatura em aberto hoje (vem do backend, que conhece o fechamento de cada cartão).
  const [atual, setAtual] = useState<string | null>(null);
  const [receitasDespesasMeses, setReceitasDespesas] = useState<ReceitasDespesasMes[] | null>(null);
  const [mes, setMes] = useState<string | null>(null);
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [faturas, setFaturas] = useState<FaturasDoMes | null>(null);
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [recentes, setRecentes] = useState<Atividade[] | null>(null);
  const [proximoMes, setProximoMes] = useState<ProximoMesPainel | null>(null);
  const [despesasMensais, setDespesasMensais] = useState<{ mes: string; itens: Movimento[] } | null>(null);
  // Lançar direto do painel (menos cliques): Pix/débito sai da conta na hora; despesa mensal vira
  // conta fixa (espera o "Paguei"); receita avulsa entra na hora.
  const [movimento, setMovimento] = useState<{ tipo: TipoMovimento; modo?: "debito" | "mensal" } | null>(null);
  const [transferindo, setTransferindo] = useState(false);

  useEffect(() => {
    if (!sessao) return;
    faturaAtual()
      .then((r) => {
        setAtual(r.mes);
        setMes((m) => m ?? r.mes);
      })
      .catch((e) => setErro(e.message));
  }, [sessao]);

  const carregar = useCallback(() => {
    if (!mes) return;
    dashboard(mes)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
    // Itens das faturas: hint das categorias e roscas por cartão. Se falhar, o painel segue sem eles.
    faturasDoMes(mes)
      .then(setFaturas)
      .catch(() => setFaturas(null));
    // Não dependem do mês escolhido, mas recarregam junto (ex.: depois de lançar uma compra).
    listarContas()
      .then(setContas)
      .catch(() => setContas(null));
    atividadesRecentes(7)
      .then(setRecentes)
      .catch(() => setRecentes(null));
    receitasDespesas()
      .then(setReceitasDespesas)
      .catch(() => setReceitasDespesas(null));
    // Despesas mensais = meses das contas fixas de despesa no mês do calendário; com todas já
    // pagas, o card passa a mostrar o mês seguinte (o que vem por aí).
    // O mês seguinte também alimenta o card "Próximo mês" (tudo o que já vence lá).
    // Um endpoint leve com os dois meses (antes eram dois Orçamentos inteiros).
    orcamentoDoPainel()
      .then((p) => {
        const doMes = p.despesasFixasAtual ?? [];
        const proximo = p.proximo;
        const tudoPago = doMes.length > 0 && doMes.every((d) => d.situacao === "PAGO");
        setDespesasMensais(
          tudoPago
            ? { mes: proximo.mes, itens: (proximo.despesas ?? []).filter((d) => d.recorrenteId != null) }
            : { mes: p.mesAtual, itens: doMes },
        );
        setProximoMes(proximo);
      })
      .catch(() => {
        setDespesasMensais(null);
        setProximoMes(null);
      });
  }, [mes]);

  useEffect(() => {
    if (sessao) carregar();
  }, [sessao, carregar]);

  if (!sessao || !mes) return null;

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={<SeletorMes mes={mes} atual={atual} onChange={setMes} />}
      >
        Painel
      </Titulo>

      {/* Lançar sem sair do painel: 2 colunas no celular, em linha a partir do sm. */}
      <div className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button onClick={() => setFormAberto(true)}>+ Cartão</Button>
        <Button variant="secondary" onClick={() => setMovimento({ tipo: "DESPESA", modo: "debito" })}>
          + Débito/Pix
        </Button>
        <Button variant="secondary" onClick={() => setMovimento({ tipo: "DESPESA", modo: "mensal" })}>
          + Despesa mensal
        </Button>
        <Button variant="secondary" onClick={() => setMovimento({ tipo: "RECEITA" })}>
          + Receita
        </Button>
        <Button variant="secondary" className="col-span-2" onClick={() => setTransferindo(true)}>
          ⇄ Transferir
        </Button>
      </div>

      <Erro mensagem={erro} />

      {carregado && cartoes.length === 0 && (
        <Cartao className="mb-6 border-blue-200 bg-blue-50">
          <p className="text-sm text-slate-700">
            Comece cadastrando seus cartões com o dia de fechamento e de vencimento de cada um.{" "}
            <Link href="/cartoes" className="font-medium text-blue-700 hover:underline">
              Cadastrar cartões →
            </Link>
          </p>
        </Cartao>
      )}

      {dados && (
        <PainelVisao
          dados={dados}
          atual={atual}
          onEscolherMes={setMes}
          faturas={faturas}
          contas={contas}
          recentes={recentes}
          receitasDespesas={receitasDespesasMeses}
          despesasMensais={despesasMensais}
          proximoMes={proximoMes}
        />
      )}

      <FormCompra
        key={formAberto ? "aberto" : "fechado"}
        aberto={formAberto}
        compra={null}
        cartoes={cartoes}
        categorias={categorias}
        onFechar={() => setFormAberto(false)}
        onSalvo={() => {
          setFormAberto(false);
          carregar();
        }}
        onCategoriaCriada={recarregar}
      />

      {movimento && (
        <FormMovimento
          key={movimento.modo ?? movimento.tipo}
          tipo={movimento.tipo}
          modo={movimento.modo}
          movimento={null}
          contas={contas ?? []}
          categorias={categorias}
          mesSugerido={mesAtual()}
          onFechar={() => setMovimento(null)}
          onSalvo={() => {
            setMovimento(null);
            carregar();
          }}
          onCategoriaCriada={recarregar}
        />
      )}
      {transferindo && (
        <ModalTransferir
          contas={contas ?? []}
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
