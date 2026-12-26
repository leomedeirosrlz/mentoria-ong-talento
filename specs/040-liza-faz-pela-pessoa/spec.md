# 040 — A Liza faz o que a pessoa já faz na tela

**Status:** Approved · **Origem:** pedido do Thiago (26/dez/2026): pedir qualquer coisa à Liza, com a permissão da própria pessoa, e poder fazer o mesmo pelo ChatGPT ou Claude.
**Fora de escopo:** schema; permissão nova; ler texto livre de registro.

## Decisões

1. **Nenhum poder novo.** Cada ferramenta chama o mesmo núcleo da tela (`src/lib/escritas*.ts`), com o cliente da pessoa e a RLS dela. Se a tela recusa, a Liza recusa com o mesmo motivo.
2. **Toda escrita tem cartão de confirmação** com o que vai acontecer, em português simples: "Posso fazer isso?", "Pode fazer", "Agora não". Nada é gravado antes.
3. **No ChatGPT e no Claude** as mesmas ferramentas saem pelo MCP. Lá quem mostra a confirmação é o aplicativo; a prévia e o consumo único continuam no servidor.
4. **Síntese dos encontros só com dado estruturado**: quantos, quando, avaliação, atividades da lista e placar dos combinados. Tema, reflexões, observações e atividade escrita à mão **não saem do servidor**; abrir isso pede o parecer previsto em `docs/lgpd/base-legal.md` §6.
5. **Horários em comum** cruzam a disponibilidade dos dois com a agenda e avançam as semanas até achar vaga (até 28 dias). Horário ocupado nunca é beco sem saída: vem com alternativas.
6. **Depois de uma ação confirmada, a leitura é refeita.** A memória curta das consultas não pode responder com o estado de antes.
7. **A prévia diz tudo o que será gravado** e é refeita na hora do "sim". Se algo mudou, nada é gravado e a pessoa confere de novo. Link da chamada que ninguém citou continua o mesmo; data e hora sem fuso são recusadas.
8. **Conectar é um passo a passo** no perfil e nos ajustes da conversa, com a chave recolhida.

## Limites conhecidos

- A escolha da ferramenta por modelo real e a conexão com o ChatGPT só se provam num ambiente publicado.
- Entre refazer a prévia e gravar há um instante sem trava; fechar pede SQL.
- Jovem não recebe síntese nem horários em comum.
