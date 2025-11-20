(() => {
	const TIME_PER_QUESTION = 18; // segundos (ajusta aquí)
	let questions = [];
	let current = 0;
	let score = 0;
	let timerInterval = null;
	let remaining = TIME_PER_QUESTION;
	let lastBarColor = getComputedStyle(document.documentElement).getPropertyValue('--pb-color')?.trim() || '#16a34a';

	// DOM
	const qText = document.getElementById('questionText');
	const choicesWrap = document.getElementById('choices');
	const timeLabel = document.getElementById('timeLabel');
	const progressBar = document.getElementById('progressBar');
	const scoreLabel = document.getElementById('score');
	const qnumLabel = document.getElementById('qnum');
	const nextBtn = document.getElementById('nextBtn');
	const resultsCard = document.getElementById('results');
	const finalScore = document.getElementById('finalScore');
	const restartBtn = document.getElementById('restartBtn');
	const questionCard = document.getElementById('questionCard');

	// util: Fisher-Yates shuffle
	function shuffle(arr){
		for(let i = arr.length - 1; i > 0; i--){
			const j = Math.floor(Math.random() * (i + 1));
			[arr[i], arr[j]] = [arr[j], arr[i]];
		}
		return arr;
	}

	// util: hex <-> rgb and lerp
	function hexToRgb(hex){
		const h = hex.replace('#','');
		return {
			r: parseInt(h.substring(0,2),16),
			g: parseInt(h.substring(2,4),16),
			b: parseInt(h.substring(4,6),16)
		};
	}
	function rgbToHex({r,g,b}){
		const toHex = v => v.toString(16).padStart(2,'0');
		return `#${toHex(Math.round(r))}${toHex(Math.round(g))}${toHex(Math.round(b))}`;
	}
	function lerpColor(a,b,t){
		const A = hexToRgb(a);
		const B = hexToRgb(b);
		return rgbToHex({
			r: A.r + (B.r - A.r) * t,
			g: A.g + (B.g - A.g) * t,
			b: A.b + (B.b - A.b) * t
		});
	}

	// anima y actualiza --pb-color suavemente
	function animateProgressColor(frac){
		const target = frac > 0.66 ? '#16a34a' : (frac > 0.33 ? '#f59e0b' : '#ef4444');
		if(target === lastBarColor) return;
		const obj = {t:0};
		anime.remove(obj);
		anime({
			targets: obj,
			t: 1,
			duration: 240,
			easing: 'linear',
			update: function() {
				const c = lerpColor(lastBarColor, target, obj.t);
				document.documentElement.style.setProperty('--pb-color', c);
			},
			complete: function() {
				lastBarColor = target;
				document.documentElement.style.setProperty('--pb-color', target);
			}
		});
	}

	// carga JSON
	async function loadQuestions(){
		try{
			const res = await fetch('questions.json', {cache: "no-store"});
			if(!res.ok) throw new Error('No se pudo cargar questions.json');
			let loaded = await res.json();
			if(!Array.isArray(loaded) || loaded.length === 0) throw new Error('No hay preguntas en questions.json');
			// barajar preguntas
			questions = shuffle(loaded.slice());
			resetGame();
		}catch(err){
			qText.textContent = 'Error cargando preguntas: ' + err.message;
			qText.style.color = 'crimson';
		}
	}

	function resetGame(){
		current = 0;
		score = 0;
		scoreLabel.textContent = `Puntuación: ${score}`;
		resultsCard.classList.add('hidden');
		questionCard.classList.remove('hidden');
		qnumLabel.textContent = `Pregunta: ${current+1}/${questions.length}`;
		showQuestion(true);
	}

	function showQuestion(first=false){
		clearInterval(timerInterval);
		remaining = TIME_PER_QUESTION;
		const q = questions[current];
		qText.textContent = q.question;
		qText.style.opacity = '0';
		choicesWrap.innerHTML = '';

		// crear copia de opciones con índice original, barajarlas y guardar nuevo índice correcto
		const optArr = q.choices.map((c,i) => ({text:c, orig:i}));
		shuffle(optArr);
		const newAnswerIndex = optArr.findIndex(x => x.orig === q.answer);
		// guardar en el objeto para referencia al evaluar respuesta
		q._shuffledAnswer = newAnswerIndex;

		// crear botones de opciones
		optArr.forEach((o, i) => {
			const btn = document.createElement('button');
			btn.className = 'choiceBtn';
			btn.setAttribute('role','listitem');
			btn.setAttribute('data-choice-index', i.toString());
			btn.textContent = o.text;
			btn.disabled = false;
			btn.addEventListener('click', () => handleAnswer(i));
			choicesWrap.appendChild(btn);
		});

		// animación de entrada (anime.js)
		anime.remove(questionCard);
		questionCard.classList.add('show');
		anime.timeline()
			.add({targets: qText, opacity:[0,1], translateY:[8,0], duration:260, easing:'easeOutCubic'})
			.add({targets: '.choiceBtn', opacity:[0,1], translateY:[8,0], delay: anime.stagger(60), duration:260, easing:'easeOutCubic'}, '-=180');

		nextBtn.disabled = true;
		updateTimeUI();
		progressBar.style.transform = 'scaleX(1)';
		animateProgressColor(1);
		startTimer();
		// focus first button for keyboard UX
		const firstBtn = choicesWrap.querySelector('button');
		if(firstBtn) firstBtn.focus();
	}

	function startTimer(){
		const start = Date.now();
		clearInterval(timerInterval);
		timerInterval = setInterval(() => {
			const elapsed = (Date.now() - start) / 1000;
			remaining = Math.max(0, TIME_PER_QUESTION - elapsed);
			updateTimeUI();
			const frac = remaining / TIME_PER_QUESTION;
			progressBar.style.transform = `scaleX(${frac})`;
			animateProgressColor(frac);
			if(remaining <= 0){
				clearInterval(timerInterval);
				applyTimeout();
			}
		}, 100);
	}

	function updateTimeUI(){
		const mm = Math.floor(remaining / 60).toString().padStart(2,'0');
		const ss = Math.floor(remaining % 60).toString().padStart(2,'0');
		timeLabel.textContent = `${mm}:${ss}`;
	}

	function handleAnswer(selected){
		clearInterval(timerInterval);
		const q = questions[current];
		const buttons = Array.from(choicesWrap.querySelectorAll('button'));
		buttons.forEach((btn, i) => {
			btn.disabled = true;
			if(i === q._shuffledAnswer) btn.classList.add('correct');
			if(i === selected && i !== q._shuffledAnswer) btn.classList.add('wrong');
		});
		if(selected === q._shuffledAnswer){
			const bonus = Math.round((remaining / TIME_PER_QUESTION) * 50);
			const gained = 100 + bonus;
			score += gained;
			scoreLabel.textContent = `Puntuación: ${score}`;
			anime({
				targets: '.correct',
				scale:[1,1.03,1],
				duration:380,
				easing:'easeOutBack'
			});
		} else {
			anime({
				targets: '.wrong',
				translateX:[0,6,0],
				duration:300,
				easing:'easeOutCubic'
			});
		}
		nextBtn.disabled = false;
	}

	function applyTimeout(){
		const q = questions[current];
		const buttons = Array.from(choicesWrap.querySelectorAll('button'));
		buttons.forEach((btn, i) => {
			btn.disabled = true;
			if(i === q._shuffledAnswer) btn.classList.add('correct');
		});
		nextBtn.disabled = false;
	}

	nextBtn.addEventListener('click', () => {
		current++;
		if(current >= questions.length){
			showResults();
		}else{
			qnumLabel.textContent = `Pregunta: ${current+1}/${questions.length}`;
			showQuestion();
		}
	});

	restartBtn.addEventListener('click', () => {
		// restablecer color y estado
		lastBarColor = getComputedStyle(document.documentElement).getPropertyValue('--pb-color')?.trim() || '#16a34a';
		resetGame();
	});

	function showResults(){
		clearInterval(timerInterval);
		questionCard.classList.add('hidden');
		resultsCard.classList.remove('hidden');
		finalScore.textContent = `Tu puntuación: ${score}`;
		anime({
			targets: resultsCard,
			opacity:[0,1],
			translateY:[8,0],
			duration:360,
			easing:'easeOutCubic'
		});
	}

	// Soporte teclado: 1..9 seleccionan opciones, N sigue, R reinicia
	document.addEventListener('keydown', (e) => {
		if(!questions || questions.length === 0) return;
		const activeResults = !resultsCard.classList.contains('hidden');
		if(activeResults){
			if(e.key.toLowerCase() === 'r') restartBtn.click();
			return;
		}
		// seleccionar opciones con teclas numéricas
		if(e.key >= '1' && e.key <= '9'){
			const idx = parseInt(e.key, 10) - 1;
			const btns = choicesWrap.querySelectorAll('button');
			if(btns[idx] && !btns[idx].disabled) btns[idx].click();
		}
		// siguiente con 'n' o Enter when next enabled and no active choices
		if((e.key.toLowerCase() === 'n' || e.key === 'Enter') && !nextBtn.disabled){
			nextBtn.click();
		}
	});

	// inicialización
	loadQuestions();
})();