/* Macacada - integração com API pública TheCocktailDB */
(() => {
  const API_BASE = 'https://www.thecocktaildb.com/api/json/v1/1';
  const form = document.getElementById('drink-search');
  const input = document.getElementById('drink-query');
  const results = document.getElementById('drink-results');
  const feedback = document.getElementById('api-feedback');
  const status = document.getElementById('api-status');
  const randomButton = document.getElementById('random-drink');

  if (!form || !results || !feedback || !status || !randomButton) return;

  function setLoading(message) {
    status.textContent = 'Consultando API...';
    feedback.textContent = message;
    results.replaceChildren();
  }

  function getIngredients(drink) {
    const items = [];
    for (let i = 1; i <= 15; i++) {
      const ingredient = drink[`strIngredient${i}`];
      if (!ingredient || !ingredient.trim()) continue;
      const measure = drink[`strMeasure${i}`];
      items.push(`${measure ? measure.trim() + ' ' : ''}${ingredient.trim()}`);
    }
    return items;
  }

  function createDrinkCard(drink) {
    const card = document.createElement('article');
    card.className = 'drink-card';

    const image = document.createElement('img');
    image.src = drink.strDrinkThumb || '';
    image.alt = `Foto de ${drink.strDrink || 'bebida'}`;
    image.loading = 'lazy';
    image.onerror = () => { image.hidden = true; };

    const content = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = drink.strDrink || 'Bebida sem nome';
    const meta = document.createElement('p');
    meta.className = 'drink-meta';
    meta.textContent = [drink.strCategory, drink.strAlcoholic, drink.strGlass].filter(Boolean).join(' · ');

    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Ver ingredientes e preparo';
    const ingredientsTitle = document.createElement('p');
    ingredientsTitle.textContent = 'Ingredientes:';
    const list = document.createElement('ul');
    const ingredients = getIngredients(drink);
    if (ingredients.length) {
      ingredients.forEach(item => {
        const li = document.createElement('li');
        li.textContent = item;
        list.append(li);
      });
    } else {
      const li = document.createElement('li');
      li.textContent = 'Ingredientes não informados.';
      list.append(li);
    }
    const instructions = document.createElement('p');
    instructions.textContent = drink.strInstructions || 'Modo de preparo não informado.';
    details.append(summary, ingredientsTitle, list, instructions);
    content.append(title, meta, details);
    card.append(image, content);
    return card;
  }

  async function requestDrinks(url, emptyMessage) {
    setLoading('Buscando informações na TheCocktailDB...');
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Erro HTTP ${response.status}`);
      const data = await response.json();
      const drinks = data.drinks || [];
      if (!drinks.length) {
        status.textContent = 'Consulta concluída';
        feedback.textContent = emptyMessage;
        return;
      }
      const fragment = document.createDocumentFragment();
      drinks.slice(0, 8).forEach(drink => fragment.append(createDrinkCard(drink)));
      results.append(fragment);
      status.textContent = 'API conectada';
      feedback.textContent = `${drinks.length} resultado(s) recebido(s) da API.`;
    } catch (error) {
      console.error('Falha ao consultar TheCocktailDB:', error);
      status.textContent = 'Falha na conexão';
      feedback.textContent = 'Não foi possível consultar a API agora. Confira sua conexão e tente novamente.';
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) {
      input.focus();
      feedback.textContent = 'Digite o nome de uma bebida para pesquisar.';
      return;
    }
    requestDrinks(`${API_BASE}/search.php?s=${encodeURIComponent(query)}`, 'Nenhuma bebida encontrada. Tente outro nome.');
  });

  randomButton.addEventListener('click', () => {
    requestDrinks(`${API_BASE}/random.php`, 'A API não retornou uma sugestão. Tente novamente.');
  });
})();
