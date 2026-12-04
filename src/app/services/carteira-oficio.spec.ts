import { ProjetoOficio } from '../models/lancamento.model';

/**
 * Carteira do Ofício nº 04/2026 — de que lado cada movimentação conta.
 *
 * As três linhas do ofício têm destinos iguais e origens diferentes: as
 * transferências saem de CAR DPG, Co.NE e Parceria MDIC, a destinação própria
 * sai da Operação Básica, e TODAS entram na Plataforma Desafio 3.0. Os
 * pagamentos também são lançados com origem na Operação Básica, que é quem
 * executa.
 *
 * Montar a carteira só por origem dava à Plataforma R$ 112.525,52 — só as
 * transferências — com utilizado zerado, enquanto ela administra
 * R$ 150.002,11 e já pagou R$ 56.700,00. O que se trava aqui são os dois
 * lados: o que o projeto abriu mão conta na origem, o que ele administra
 * conta no destino.
 */

interface Mov {
  tipo: string;
  origem: string;
  destino: string;
  valor: number;
}

const TRANSFERENCIA = 'transferência interna de rendimentos';
const PROPRIA = 'destinação própria';
const UTILIZACAO = 'utilização da carteira';

const PLATAFORMA = 'Plataforma Desafio 3.0';
const OB = 'Operação Básica';

/** Recorte real das movimentações vigentes do Ofício nº 04/2026. */
const MOVIMENTACOES: Mov[] = [
  { tipo: TRANSFERENCIA, origem: 'CAR DPG', destino: PLATAFORMA, valor: 72847.81 },
  { tipo: TRANSFERENCIA, origem: 'Co.NE', destino: PLATAFORMA, valor: 26200.66 },
  { tipo: TRANSFERENCIA, origem: 'Parceria MDIC', destino: PLATAFORMA, valor: 13477.05 },
  { tipo: PROPRIA, origem: OB, destino: PLATAFORMA, valor: 37476.59 },
  { tipo: UTILIZACAO, origem: OB, destino: PLATAFORMA, valor: 21600.00 },
  { tipo: UTILIZACAO, origem: OB, destino: PLATAFORMA, valor: 35100.00 },
];

const cent = (v: number) => Math.round(v * 100) / 100;

/**
 * Réplica fiel do trecho de `apurarOficio` que reparte as movimentações por
 * projeto. Sem HTTP: o que importa aqui é de que lado cada soma olha.
 */
function carteiraDe(projeto: string): Pick<
  ProjetoOficio,
  'transferidoCedido' | 'transferidoRecebido' | 'destinacaoPropria' | 'propriaRecebida'
  | 'destinado' | 'carteiraSobGestao' | 'utilizado' | 'carteiraDisponivel'
> {
  const somar = (f: (m: Mov) => boolean) =>
    cent(MOVIMENTACOES.filter(f).reduce((s, m) => s + m.valor, 0));

  const cedido = somar(m => m.tipo === TRANSFERENCIA && m.origem === projeto);
  const recebido = somar(m => m.tipo === TRANSFERENCIA && m.destino === projeto);
  const propria = somar(m => m.tipo === PROPRIA && m.origem === projeto);
  const propriaRecebida = somar(m => m.tipo === PROPRIA && m.destino === projeto);
  const utilizado = somar(m => m.tipo === UTILIZACAO && m.destino === projeto);

  return {
    transferidoCedido: cedido,
    transferidoRecebido: recebido,
    destinacaoPropria: propria,
    propriaRecebida,
    destinado: cent(cedido + propria),
    carteiraSobGestao: cent(recebido + propriaRecebida),
    utilizado,
    carteiraDisponivel: cent(recebido + propriaRecebida - utilizado),
  };
}

describe('Carteira do Ofício nº 04/2026', () => {
  it('dá à Plataforma os R$ 150.002,11 que ela administra, não só as transferências', () => {
    const p = carteiraDe(PLATAFORMA);
    expect(p.transferidoRecebido).toBe(112525.52);
    expect(p.propriaRecebida).toBe(37476.59);
    expect(p.carteiraSobGestao).toBe(150002.11);
  });

  it('abate da carteira da Plataforma os pagamentos já feitos', () => {
    const p = carteiraDe(PLATAFORMA);
    expect(p.utilizado).toBe(56700.00);
    expect(p.carteiraDisponivel).toBe(93302.11);
  });

  it('a Plataforma não abriu mão de nada — ela recebeu', () => {
    const p = carteiraDe(PLATAFORMA);
    expect(p.destinado).toBe(0);
    expect(p.transferidoCedido).toBe(0);
    expect(p.destinacaoPropria).toBe(0);
  });

  it('a Operação Básica destinou R$ 37.476,59 e não guarda carteira própria', () => {
    const ob = carteiraDe(OB);
    // Conta como o que ela abriu mão: é o que zera o saldo livre dela no corte.
    expect(ob.destinacaoPropria).toBe(37476.59);
    expect(ob.destinado).toBe(37476.59);
    // A carteira é do destino. A OB executa, mas o saldo não é dela.
    expect(ob.carteiraSobGestao).toBe(0);
    expect(ob.utilizado).toBe(0);
  });

  it('os cedentes abrem mão do saldo integral e não recebem carteira', () => {
    for (const [projeto, valor] of [
      ['CAR DPG', 72847.81], ['Co.NE', 26200.66], ['Parceria MDIC', 13477.05],
    ] as [string, number][]) {
      const c = carteiraDe(projeto);
      expect(c.transferidoCedido).toBe(valor);
      expect(c.destinado).toBe(valor);
      expect(c.carteiraSobGestao).toBe(0);
    }
  });

  it('a destinação própria é o mesmo dinheiro visto dos dois lados, contado uma vez', () => {
    const total = cent(carteiraDe(PLATAFORMA).carteiraSobGestao);
    const abriramMao = cent(
      [PLATAFORMA, OB, 'CAR DPG', 'Co.NE', 'Parceria MDIC']
        .reduce((s, p) => s + carteiraDe(p).destinado, 0)
    );
    expect(total).toBe(150002.11);
    expect(abriramMao).toBe(150002.11);
  });
});
