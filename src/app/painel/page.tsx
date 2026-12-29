"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell, Titulo } from "@/components/app-shell";
import { FormCompra } from "@/components/form-compra";
import { FormMovimento, ModalTransferir } from "@/components/orcamento";
import { PainelVisao } from "@/components/painel-visao";
import { SeletorMes } from "@/components/seletor-mes";
import { RotuloAcao } from "@/components/rotulo-acao";
import { Button, Cartao, Erro } from "@/components/ui";
import {
  Atividade,
  atividadesRecentes,
  Conta,
  dashboard,
  Dashboard,
  faturasDoMes,
  FaturasDoMes,
  listarContas,
  Movimento,
  ProximoMesPainel,
  ResumoMesPainel,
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
  // Abre na fatura em aberto hoje: sem mês escolhido, o backend (que conhece o fechamento de
  // cada cartão) decide e devolve qual é. Assim não há uma chamada a mais só para descobrir o mês.
  const [atual, setAtual] = useState<string | null>(null);
  const [escolhido, setMes] = useState<string | null>(null);
  const mes = escolhido ?? atual;
  const [receitasDespesasMeses, setReceitasDespesas] = useState<ReceitasDespesasMes[] | null>(null);
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [faturas, setFaturas] = useState<FaturasDoMes | null>(null);
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [recentes, setRecentes] = useState<Atividade[] | null>(null);
  const [proximoMes, setProximoMes] = useState<ProximoMesPainel | null>(null);
  const [resumo, setResumo] = useState<{ mes: string; r: ResumoMesPainel | null } | null>(null);
  const [despesasMensais, setDespesasMensais] = useState<{ mes: string; itens: Movimento[] } | null>(null);
  // Lançar direto do painel só o do dia a dia (menos cliques): Pix/débito sai da conta na hora;
  // receita avulsa entra na hora. Despesa mensal (conta fixa) fica no Orçamento / Contas fixas.
  const [movimento, setMovimento] = useState<{ tipo: TipoMovimento; modo?: "debito" } | null>(null);
  const [transferindo, setTransferindo] = useState(false);

  // Só o que depende do mês escolhido: trocar de mês recarrega estes dois e nada mais.
  const carregarMes = useCallback(() => {
    dashboard(escolhido)
      .then((d) => {
        if (escolhido === null) setAtual(d.competencia);
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
    // Itens das faturas: hint das categorias e roscas por cartão. Se falhar, o painel segue sem eles.
    faturasDoMes(escolhido)
      .then(setFaturas)
      .catch(() => setFaturas(null));
  }, [escolhido]);

  // Não dependem do mês escolhido: carregam ao abrir e depois de lançar algo.
  const carregarGeral = useCallback(() => {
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
        setResumo({ mes: p.mesAtual, r: p.resumo ?? null });
      })
      .catch(() => {
        setDespesasMensais(null);
        setProximoMes(null);
        setResumo(null);
      });
  }, []);

  const carregar = useCallback(() => {
    carregarMes();
    carregarGeral();
  }, [carregarMes, carregarGeral]);

  useEffect(() => {
    if (sessao) carregarMes();
  }, [sessao, carregarMes]);

  useEffect(() => {
    if (sessao) carregarGeral();
  }, [sessao, carregarGeral]);

  if (!sessao) return null;

  return (
    <AppShell sessao={sessao}>
      <Titulo
        acoes={mes && <SeletorMes mes={mes} atual={atual} onChange={setMes} />}
      >
        Painel
      </Titulo>

      {/* Lançar sem sair do painel: 2x2 no celular, em linha a partir do sm. */}
      <div className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button onClick={() => setFormAberto(true)}>
          <RotuloAcao acao="cartao">Cartão</RotuloAcao>
        </Button>
        <Button variant="secondary" onClick={() => setMovimento({ tipo: "DESPESA", modo: "debito" })}>
          <RotuloAcao acao="saida">Débito/Pix</RotuloAcao>
        </Button>
        <Button variant="secondary" onClick={() => setMovimento({ tipo: "RECEITA" })}>
          <RotuloAcao acao="entrada">Receita</RotuloAcao>
        </Button>
        <Button variant="secondary" onClick={() => setTransferindo(true)}>
          <RotuloAcao acao="transferir">Transferir</RotuloAcao>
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

      {/* A tela aparece na hora; os números entram quando chegam. */}
      {!dados && !erro && (
        <div className="space-y-6" role="status" aria-label="Carregando o painel">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        </div>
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
          resumo={resumo}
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
