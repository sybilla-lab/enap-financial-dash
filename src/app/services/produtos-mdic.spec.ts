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
 * O que se trava aqui: as colunas são achadas pelo texto do cabeçalho, o teto
 * sai das células que o documento nomeia, "Disseminação" é exibida como
 * "Disseminação do Conhecimento", e falta de dado vira aviso em vez de teto
 * zerado com cara de teto real.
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

/** Recorte real de "Produtos e Entregas": tetos em E2, E7 e E14. */
const CSV_PRODUTOS = [
  'Produto,,,,"837.808,22"',
  ',,,,',
  ',,,,',
  ',,,,',
  ',,,,',
  ',,,,',
  'Produto,,,,"328.419,47"',
  ',,,,',
  ',,,,',
  ',,,,',
  ',,,,',
  ',,,,',
  ',,,,',
  'Produto,,,,"163.730,40"',
].join('\n');

describe('Execução por produto • Parceria MDIC', () => {
  let service: DataService;
  let http: HttpTestingController;

  const carregar = (lancs = CSV_LANCAMENTOS, prods: string | null = CSV_PRODUTOS): FonteProdutosMdic => {
    let fonte!: FonteProdutosMdic;
    service.getProdutosMdic().subscribe(f => (fonte = f));
    http.expectOne(environment.mdicLancamentosUrl).flush(lancs);
    if (environment.mdicProdutosUrl && prods !== null) {
      http.expectOne(environment.mdicProdutosUrl).flush(prods);
    }
    return fonte;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [DataService] });
    service = TestBed.inject(DataService);
    http = TestBed.inject(HttpTestingController);
    http.match(r => r.url !== environment.mdicLancamentosUrl
                 && r.url !== environment.mdicProdutosUrl).forEach(r => r.flush(''));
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
    const deslocado = CSV_LANCAMENTOS
      .split('\n')
      .map(l => (l.startsWith(',') ? ',' + l : l))
      .join('\n');
    const f = carregar(deslocado);
    expect(f.porNumPag.get('10460250')).toBe('Inovativa');
    expect(f.porNumPag.get('10611880')).toBe('Disseminação');
  });

  it('exibe Disseminação como Disseminação do Conhecimento', () => {
    expect(service.rotuloProdutoMdic('Disseminação')).toBe('Disseminação do Conhecimento');
    expect(service.rotuloProdutoMdic('Inovativa')).toBe('Inovativa');
    expect(service.rotuloProdutoMdic('Cidades que Impactam')).toBe('Cidades que Impactam');
  });

  it('avisa, em vez de zerar, quando "Produtos e Entregas" não está publicada', () => {
    if (environment.mdicProdutosUrl) {
      pending('a aba já está configurada; este caso cobre a ausência da fonte');
      return;
    }
    const f = carregar();
    expect(f.tetos.size).toBe(0);
    expect(f.totalTetos).toBe(0);
    expect(f.avisos.some(a => a.includes('Produtos e Entregas'))).toBeTrue();
  });

  it('lê os três tetos de E2, E7 e E14 e fecha em R$ 1.329.958,09', () => {
    if (!environment.mdicProdutosUrl) {
      pending('aba "Produtos e Entregas" ainda não publicada');
      return;
    }
    const f = carregar();
    expect(f.tetos.get('Inovativa')).toBe(837808.22);
    expect(f.tetos.get('Cidades que Impactam')).toBe(328419.47);
    expect(f.tetos.get('Disseminação')).toBe(163730.40);
    expect(f.totalTetos).toBe(1329958.09);
  });
});
