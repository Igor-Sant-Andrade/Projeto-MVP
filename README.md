# Macacada 🐒🍌

Jogo de cartas web baseado nas mecânicas de blefe, dedução e influência de *Coup*, ambientado na selva. Enfrente oponentes controlados por inteligência artificial em três níveis de dificuldade e seja o último macaco com cartas ativas.

---

## 🎮 Como Jogar

Cada jogador começa com **2 cartas ocultas** (influências) e **2 bananas 🍌**. A cada turno, você realiza uma ação — podendo falar a verdade sobre as cartas que possui ou blefar.

* **Desafios (⚔️):** Qualquer jogador pode duvidar de uma ação ou bloqueio baseado em personagem. Se quem declarou tiver a carta, o desafiante perde uma influência (e a carta revelada é embaralhada e substituída). Se for um blefe, quem mentiu perde uma carta e a ação falha.
* **Bloqueios (🛡️):** Certos personagens impedem ações de outros jogadores e também estão sujeitos a desafios.
* **Limite de Bananas:** Ao acumular **10 ou mais bananas 🍌**, o jogador é obrigado a aplicar um **Golpe**.

### Personagens e Ações

| Personagem | Ação | Efeito | Bloqueia |
| :--- | :--- | :--- | :--- |
| 🦍 **Gorila Rei** | Taxar | Ganha **+3 🍌** | Ajuda externa |
| 🐒 **Macaco Ninja** | Assassinar | Paga **3 🍌** para eliminar 1 carta de um alvo | — |
| 🐵 **Macaco Capitão** | Extorquir | Rouba até **2 🍌** de outro jogador | Extorsão |
| 🦧 **Orangotango Embaixador** | Trocar | Compra 2 cartas do baralho e escolhe quais manter | Extorsão |
| 🙈 **Mico Condessa** | — | — | Assassinato |

**Ações gerais (sem personagem):**
* **Renda:** Ganha **+1 🍌** (não pode ser bloqueada nem desafiada).
* **Ajuda externa:** Ganha **+2 🍌** (pode ser bloqueada pelo Gorila Rei).
* **Golpe:** Paga **7 🍌** para eliminar 1 carta de um alvo (não pode ser bloqueado nem desafiado).

---

## 📁 Estrutura do Projeto

```text
├── index.html   # Estrutura da interface, seletor de dificuldade e chat da selva
├── Style.css    # Estilização responsiva, animações e suporte a tema claro/escuro
├── script.js    # Motor do jogo (MacacadaAPI) e renderização do DOM
└── README.md    # Documentação do projeto


## 🌐 API pública utilizada

O projeto consome a **TheCocktailDB**, uma API pública de bebidas e receitas. A integração aparece na seção **Balcão do Bar**, dentro do site.

### Funcionalidades integradas
- Pesquisa de bebidas pelo nome.
- Sugestão de uma bebida aleatória.
- Exibição da foto, categoria, tipo, copo, ingredientes, medidas e modo de preparo quando esses dados estiverem disponíveis.
- Estados de carregamento, ausência de resultados e falha de conexão.

### Como funciona
O arquivo `api.js` utiliza `fetch()` para fazer requisições HTTPS aos endpoints da TheCocktailDB e trata a resposta JSON para montar os cards na página. A chave pública de teste `1` é usada no endereço da API, conforme permitido para desenvolvimento e uso educacional.

- Documentação oficial: https://www.thecocktaildb.com/api.php
- Exemplo de pesquisa: https://www.thecocktaildb.com/api/json/v1/1/search.php?s=margarita
- Exemplo aleatório: https://www.thecocktaildb.com/api/json/v1/1/random.php

### Executar
Abra `index.html` em um navegador com conexão à internet. Para evitar restrições de execução de arquivos locais em alguns navegadores, recomenda-se iniciar um servidor estático local (por exemplo, a extensão Live Server do VS Code).

> A API externa é independente da API interna do jogo. A primeira fornece dados de bebidas; a segunda, se utilizada, controla ou registra dados do próprio Macacada.
