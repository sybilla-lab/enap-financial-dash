import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DataService } from './data.service';
import { FonteProdutosMdic } from '../models/lancamento.model';
import { environment } from '../../environments/environment';

/**
 * Execução por produto da Parceria MDIC.
 *
 * A Parceria MDIC continua sendo UM projeto; o produto é um detalhamento
 * dentro dele. A classificação é pelo Nº pag, que a Base e a planilha de
 * origem têm em comum — cruzar por data, fornecedor e valor casaria
 * pagamentos distintos do mesmo fornecedor no mesmo dia.
 *
 * Os tetos saem de "Produtos e Entregas" quando ela está publicada. Enquanto
 * não está, valem os informados — e o que se trava aqui é que eles não ficam
 * soltos: são conferidos contra o total do TED no DFC e contra a soma das
 * cinco entregas da aba "Ação 3". Divergindo, a tela avisa.
 */

/** Recorte real da aba "Lançamentos": Nº pag em B, Produto em I. */
const CSV_LANCAMENTOS = [
  ',,,,,,,,,,,,',
  ',Nº pag,Nº DL,Data,Fornecedor,Valor,Categoria,Status,Produto,Taxa Administrativa?,Mês,,',
  ',10460250,9,03/07/2026,21.787.888 VITOR MARCHI MORENO DIAS,"10.444,00",1.2.2 Serviços de Especialistas,✅,Inovativa,,07/ 26,,',
  ',10494627,2725,10/07/2026,INSIGHT RECURSOS HUMANOS LTDA,"12.500,00",1.2.3 Serviços de seleção,✅,Cidades que Impactam,,07/ 26,,',
  ',10611880,318,12/09/2026,GRAFICA E EDITORA LTDA,"550,00",2.2.1 Material,✅,Disseminação,,09/ 26,,',
  ',10700001,44,02/10/2026,FORNECEDOR SEM PRODUTO LTDA,"1.000,00",1.2.2 Serviços de Especialistas,✅,,,10/ 26,,',
].join('\n');

/** Recorte de "Produtos e Entregas": tetos em E2, E7 e E14. */
const CSV_PRODUTOS = [
  'Produto,,,,"837.808,22"',
  ',,,,', ',,,,', ',,,,', ',,,,', ',,,,',
  'Produto,,,,"328.419,47"',
  ',,,,', ',,,,', ',,,,', ',,,,', ',,,,', ',,,,',
  'Produto,,,,"163.730,40"',
].join('\n');

/** DFC real: o total do TED fecha a conferência da soma dos tetos. */
const CSV_DFC = [
  ',,,,',
  ',DFC - Parceria MDIC,,,',
  ',ENTRADAS,"1.329.958,09",,"1.329.958,09"',
  ',TOTAL,,,"1.329.958,09"',
].join('\n');

/** Aba "Ação 3" real: as cinco entregas somam o teto da Disseminação. */
const CSV_ACAO3 = [
  ',,',
  ',Planejamento Pedagógico e Alinhamento Técnico,"17.453,13"',
  ',Desenvolvimento de Conteúdo e Materiais Didáticos,"48.337,50"',
  ',Produção Audiovisual e Adequação Técnica,"76.888,77"',
  ',Validação Institucional e Migração para a EV.G,"3.672,00"',
  ',Consolidação e Relatório Final,"17.379,00"',
].join('\n');

describe('Execução por produto • Parceria MDIC', () => {
  let service: DataService;
  let http: HttpTestingController;

  const carregar = (
    lancs: string = CSV_LANCAMENTOS,
    conf: { dfc?: string; acao3?: string } = {},
  ): FonteProdutosMdic => {
    let fonte!: FonteProdutosMdic;
    service.getProdutosMdic().subscribe(f => (fonte = f));
    http.expectOne(environment.mdicLancamentosUrl).flush(lancs);
    if (environment.mdicProdutosUrl) {
      http.expectOne(environment.mdicProdutosUrl).flush(CSV_PRODUTOS);
    } else {
      http.expectOne(environment.mdicDfcUrl).flush(conf.dfc ?? CSV_DFC);
      http.expectOne(environment.mdicAcao3Url).flush(conf.acao3 ?? CSV_ACAO3);
    }
    return fonte;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [DataService] });
    service = TestBed.inject(DataService);
    http = TestBed.inject(HttpTestingController);
    const daFonte = (url: string) =>
      url === environment.mdicLancamentosUrl || url === environment.mdicProdutosUrl
      || url === environment.mdicDfcUrl || url === environment.mdicAcao3Url;
    http.match(r => !daFonte(r.url)).forEach(r => r.flush(''));
  });

  it('classifica cada pagamento pelo Nº pag', () => {
    const f = carregar();
    expect(f.porNumPag.get('10460250')).toBe('Inovativa');
    expect(f.porNumPag.get('10494627')).toBe('Cidades que Impactam');
    expect(f.porNumPag.get('10611880')).toBe('Disseminação');
  });

  it('deixa de fora o pagamento sem produto na origem, para virar "sem vínculo"', () => {
    const f = carregar();
    expect(f.porNumPag.has('10700001')).toBeFalse();
    expect(f.avisos.some(a => a.includes('sem produto preenchido'))).toBeTrue();
  });

  it('acha as colunas pelo cabeçalho, não pela posição', () => {
    // Uma coluna nova antes do Nº pag não pode trocar a classificação.
    const deslocado = CSV_LANCAMENTOS.split('\n').map(l => ',' + l).join('\n');
    const f = carregar(deslocado);
    expect(f.porNumPag.get('10460250')).toBe('Inovativa');
    expect(f.porNumPag.get('10611880')).toBe('Disseminação');
  });

  it('exibe Disseminação como Disseminação do Conhecimento', () => {
    expect(service.rotuloProdutoMdic('Disseminação')).toBe('Disseminação do Conhecimento');
    expect(service.rotuloProdutoMdic('Inovativa')).toBe('Inovativa');
    expect(service.rotuloProdutoMdic('Cidades que Impactam')).toBe('Cidades que Impactam');
  });

  it('traz os três tetos e fecha em R$ 1.329.958,09', () => {
    const f = carregar();
    expect(f.tetos.get('Inovativa')).toBe(837808.22);
    expect(f.tetos.get('Cidades que Impactam')).toBe(328419.47);
    expect(f.tetos.get('Disseminação')).toBe(163730.40);
    expect(f.totalTetos).toBe(1329958.09);
  });

  it('confere os tetos informados contra o TED e a Ação 3, sem avisar quando batem', () => {
    if (environment.mdicProdutosUrl) {
      pending('a aba "Produtos e Entregas" está configurada; a conferência cobre a ausência dela');
      return;
    }
    const f = carregar();
    expect(f.avisos.filter(a => a.includes('TED') || a.includes('Ação 3'))).toEqual([]);
  });

  it('avisa quando a soma dos tetos discorda do TED no DFC', () => {
    if (environment.mdicProdutosUrl) { pending('aba configurada'); return; }
    const f = carregar(CSV_LANCAMENTOS, { dfc: CSV_DFC.split('1.329.958,09').join('1.400.000,00') });
    expect(f.avisos.some(a => a.includes('de TED'))).toBeTrue();
    // O número continua exibido: o aviso acompanha, não substitui.
    expect(f.tetos.get('Inovativa')).toBe(837808.22);
  });

  it('avisa quando a aba "Ação 3" discorda do teto da Disseminação', () => {
    if (environment.mdicProdutosUrl) { pending('aba configurada'); return; }
    const f = carregar(CSV_LANCAMENTOS, { acao3: CSV_ACAO3.replace('"17.379,00"', '"20.000,00"') });
    expect(f.avisos.some(a => a.includes('Ação 3'))).toBeTrue();
  });

  it('não deixa a fonte sem conferência em silêncio', () => {
    if (environment.mdicProdutosUrl) { pending('aba configurada'); return; }
    const f = carregar(CSV_LANCAMENTOS, { dfc: '' });
    expect(f.avisos.some(a => a.includes('sem conferência'))).toBeTrue();
  });
});
