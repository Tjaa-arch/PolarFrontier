'use strict';
// Internet play: invitations, the saved relay server and its installation on a VPS.
// Regular DOM forms are used here because players need to paste text and pick key files.
const onlineUI=(()=>{
  const STORE='polarFrontier.online';
  const available=Boolean(bridge&&typeof bridge.hostOnline==='function');
  const vps=bridge&&bridge.vps;
  let box=null,body=null,form=null,timer=0,run=0;

  // ---- Data ----
  const ADDRESS=/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;
  function split(text,secret){
    const m=String(text||'').trim().replace(/\s*[\/#\s]\s*/,'/').split('/');
    return m.length===2&&ADDRESS.test(m[0])&&secret.test(m[1])?{address:m[0],secret:m[1]}:null;
  }
  const parseInvite=text=>split(text,/^[A-Za-z0-9]{6}$/);
  const parseServer=text=>split(text,/^[A-Za-z0-9]{16,64}$/);
  function loadServer(){
    try{
      const s=JSON.parse(localStorage.getItem(STORE));
      return s&&ADDRESS.test(s.address)&&/^[A-Za-z0-9]{16,64}$/.test(s.key)?s:null;
    }catch(e){return null;}
  }
  function saveServer(address,key){
    try{localStorage.setItem(STORE,JSON.stringify({address,key}));}catch(e){/* Works until restart. */}
    server={address,key};
  }
  let server=loadServer();

  async function copy(text){
    try{await navigator.clipboard.writeText(text);return true;}catch(e){/* Older WebView. */}
    const area=document.createElement('textarea');
    area.value=text;area.style.cssText='position:fixed;opacity:0;user-select:text;-webkit-user-select:text';
    document.body.append(area);area.select();
    let ok=false;
    try{ok=document.execCommand('copy');}catch(e){/* Show failure below. */}
    area.remove();return ok;
  }

  // ---- DOM helpers. Text from the network is only ever assigned as textContent. ----
  function el(tag,props={},...children){
    const node=document.createElement(tag);
    for(const [k,v] of Object.entries(props)){
      if(k==='class')node.className=v;else if(k==='for')node.htmlFor=v;else node[k]=v;
    }
    node.append(...children.filter(v=>v!==null&&v!==undefined));
    return node;
  }
  const action=(text,fn,kind='')=>el('button',{type:'button',class:kind,textContent:text,onclick:fn});
  const note=(text,kind='')=>el('p',{class:'note '+kind,textContent:text});
  const row=(...items)=>el('div',{class:'row'},...items);
  let fieldId=0;
  function field(title,props={},wide=false){
    const id='online-f'+(++fieldId);
    const input=el(props.rows?'textarea':'input',{id,autocomplete:'off',spellcheck:false,...props});
    input.setAttribute('autocapitalize','off');input.setAttribute('autocorrect','off');
    const wrap=el('div',{class:'field'+(wide?' wide':'')},el('label',{for:id,textContent:title}),input);
    wrap.input=input;return wrap;
  }
  function screen(title,...items){
    clearTimeout(timer);++run;
    body.replaceChildren(el('h2',{textContent:title}),...items.filter(Boolean));
    body.scrollTop=0;
  }

  const CSS=`
#online{color-scheme:dark;position:fixed;inset:0;z-index:5;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:max(10px,3vh) 10px;box-sizing:border-box;background:#020c1cdd;touch-action:pan-y;font:16px/1.4 Exo,sans-serif;color:#e8f8ff}
#online>div{position:relative;width:min(640px,100%);box-sizing:border-box;margin:auto;padding:20px 24px;background:linear-gradient(var(--hi),var(--lo));border:3px solid var(--edge);box-shadow:0 0 0 3px #060b16,inset 0 0 0 2px #060b16;border-radius:10px}
#online h2{margin:0 48px 14px 0;font:22px Russo,sans-serif;color:var(--accent)}
#online h3{margin:0 0 8px;font:17px Russo,sans-serif}
#online section{margin:0 0 12px;padding:14px;background:#071523aa;border:1px solid var(--edge);border-radius:8px}
#online .row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:10px}
#online .field{flex:1 1 150px;min-width:0}#online .wide{flex-basis:100%}
#online label{display:block;margin-bottom:4px;font-size:14px;color:#9fbccd}
#online input,#online textarea{width:100%;box-sizing:border-box;padding:10px 12px;font:16px Exo,sans-serif;color:#fff;background:#061220;border:1px solid #5888a2;border-radius:6px;user-select:text;-webkit-user-select:text;touch-action:auto}
#online textarea{height:76px;resize:vertical;font:12px monospace}
#online button{min-height:44px;padding:8px 16px;font:16px Exo,sans-serif;color:#fff;background:var(--btn);border:2px solid var(--edge);border-radius:6px;cursor:pointer}
#online button:hover{background:#21436a}#online button:disabled{opacity:.5;cursor:default}
#online button.main{background:#0c5a70;border-color:#75eeff}#online button.main:hover{background:#11748f}
#online button.on{border-color:#75eeff;color:#75eeff}
#online button.close{position:absolute;right:14px;top:12px;width:44px;padding:0;font-size:22px}
#online :focus-visible{outline:2px solid #75eeff;outline-offset:1px}
#online .note{margin:8px 0 0;color:#9fbccd;font-size:15px}#online .bad{color:#ffca65}#online .good{color:#70f7a4}
#online code{font:15px monospace;color:#75eeff;word-break:break-all;user-select:text;-webkit-user-select:text}
#online ol{margin:0;padding-left:22px}#online li{margin:3px 0}
#online table{width:100%;border-collapse:collapse;font-size:15px}
#online td{padding:7px 8px;border-top:1px solid #29415888;vertical-align:top}#online td:first-child{width:32%;color:#9fbccd}`;

  function open(){
    if(!available)return;
    if(!box){
      document.head.append(el('style',{textContent:CSS}));
      body=el('div');
      box=el('div',{id:'online'},body);
      box.setAttribute('role','dialog');box.setAttribute('aria-label','Игра через интернет');
      // Typing must not trigger camera or unit shortcuts underneath.
      box.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();back();}
        if(e.key!=='F11')e.stopPropagation();
      });
    }
    // Те же цвета, что у рамок расы в ui.py.
    const look=[['#1c334c','#0a192b','#678398','#17304a','#75eeff'],['#153059','#0b1a38','#b58139','#122647','#ffe890'],['#35223a','#1d1223','#a8653a','#2d1f33','#c5fa69']][uiRace()];
    ['hi','lo','edge','btn','accent'].forEach((k,i)=>box.style.setProperty('--'+k,look[i]));
    document.body.append(box);
    home();
  }
  function close(){
    clearTimeout(timer);++run;
    if(vps)vps.cancel().catch(()=>{});
    form=null; // Passwords live only in this form.
    if(box)box.remove();
    lastView='';
  }
  let previous=null;
  function back(){
    if(!box||!box.isConnected)return false;
    if(previous)previous();else close();
    return true;
  }
  const closeButton=()=>{
    const b=action('×',close,'close');b.setAttribute('aria-label','Закрыть');return b;
  };

  // ---- Screens ----
  function home(message='',kind='bad'){
    previous=null;
    const invite=field('Приглашение от ведущего',{placeholder:'203.0.113.5/K7M2QX',maxLength:270});
    const joinError=note('','bad');
    const join=()=>{
      const v=parseInvite(invite.input.value);
      if(!v){joinError.textContent='Приглашение состоит из адреса и кода: 203.0.113.5/K7M2QX';return;}
      close();lan.joinOnline(v.address,v.secret.toUpperCase());
    };
    invite.input.onkeydown=e=>{if(e.key==='Enter')join();};
    const joining=el('section',{},el('h3',{textContent:'Войти в комнату'}),
      row(invite,action('Войти',join,'main')),joinError);

    const hosting=el('section',{},el('h3',{textContent:'Создать комнату'}));
    if(server){
      const state=note(message,kind);
      hosting.append(note('Сервер: '+server.address));
      hosting.append(row(
        action('Создать комнату',()=>{const s=server;close();lan.hostOnline(s.address,s.key);},'main'),
        vps?action('Проверить связь',async()=>{
          state.className='note';state.textContent='Проверяю…';
          let error='Не удалось выполнить проверку.';
          try{error=(await vps.check(server.address,server.key)).error;}catch(e){/* Keep the message. */}
          state.className='note '+(error?'bad':'good');state.textContent=error||'Сервер работает.';
        }):null,
        action('Скопировать адрес и ключ',async()=>{
          const ok=await copy(server.address+'/'+server.key);
          state.className='note '+(ok?'good':'bad');
          state.textContent=ok?'Скопировано. С этим ключом друг сможет сам создавать комнаты на вашем сервере.':'Не удалось скопировать.';
        })));
      hosting.append(row(action('Другой сервер',choose)),state);
    }else{
      hosting.append(note('Чтобы создавать комнаты, нужен сервер. Он один на всю компанию, гостям ничего настраивать не нужно.'));
      hosting.append(serverButtons());
      if(message)hosting.append(note(message,kind));
    }
    screen('Игра через интернет',closeButton(),joining,hosting,row(action('Какой VPS арендовать',()=>guide(home))));
  }
  function serverButtons(){
    return row(vps?action('Установить на VPS',setup,'main'):null,action('Ввести адрес и ключ',manual,vps?'':'main'));
  }
  function choose(){
    previous=()=>home();
    screen('Другой сервер',closeButton(),
      el('section',{},note('Новый сервер заменит сохранённый '+(server?server.address:'')+'.'),serverButtons()),
      row(action('Назад',()=>home())));
  }
  function manual(){
    previous=()=>home();
    const value=field('Адрес и ключ сервера',{placeholder:'203.0.113.5/ключ',maxLength:330},true);
    const error=note('','bad');
    const save=()=>{
      const v=parseServer(value.input.value);
      if(!v){error.textContent='Вставьте строку вида адрес/ключ целиком.';return;}
      saveServer(v.address,v.secret);home('Сервер сохранён.','good');
    };
    value.input.onkeydown=e=>{if(e.key==='Enter')save();};
    screen('Адрес и ключ',closeButton(),el('section',{},
      note('Владелец сервера может получить эту строку кнопкой «Скопировать адрес и ключ».'),
      row(value),error,vps?null:note('Установить сервер на VPS можно в версии игры для ПК.')),
      row(action('Сохранить',save,'main'),action('Назад',()=>home())));
    value.input.focus();
  }

  function buildForm(){
    const f={
      host:field('IP-адрес VPS',{placeholder:'203.0.113.5',maxLength:253}),
      port:field('Порт SSH',{value:'22',inputMode:'numeric',maxLength:5}),
      user:field('Логин',{value:'root',maxLength:64}),
      password:field('Пароль',{type:'password'},true),
      key:field('Закрытый ключ SSH',{rows:4,placeholder:'-----BEGIN OPENSSH PRIVATE KEY-----'},true),
      file:field('или выберите файл ключа (id_ed25519, id_rsa, .ppk)',{type:'file'},true),
      passphrase:field('Пароль от ключа, если есть',{type:'password'}),
      sudo:field('Пароль sudo, если логин не root',{type:'password'}),
      byKey:false
    };
    f.file.input.onchange=async()=>{
      const file=f.file.input.files[0];
      if(!file)return;
      if(file.size>64*1024){f.error.textContent='Это не похоже на файл ключа.';return;}
      f.key.input.value=await file.text();
    };
    const byPassword=action('Пароль',()=>mode(false)),byKey=action('Ключ SSH',()=>mode(true));
    const passwordPart=row(f.password),keyPart=el('div',{},row(f.key),row(f.file),row(f.passphrase,f.sudo));
    function mode(key){
      f.byKey=key;
      byPassword.className=key?'':'on';byKey.className=key?'on':'';
      byPassword.setAttribute('aria-pressed',!key);byKey.setAttribute('aria-pressed',key);
      passwordPart.style.display=key?'none':'';keyPart.style.display=key?'':'none';
    }
    f.error=note('','bad');
    f.node=el('form',{onsubmit:e=>{e.preventDefault();submit();}},el('section',{},
      note('Введите данные из письма или панели хостера. Игра подключится по SSH и сама установит сервер. Логин, пароль и ключ SSH не сохраняются.'),
      row(f.host,f.port,f.user),row(byPassword,byKey),passwordPart,keyPart,f.error),
      row(el('button',{type:'submit',class:'main',textContent:'Установить'}),
        action('Какой VPS арендовать',()=>guide(setup)),action('Назад',()=>home())));
    mode(false);
    return f;
  }
  function setup(){
    if(!form)form=buildForm();
    previous=()=>home();
    screen('Установка на VPS',closeButton(),form.node);
  }
  async function submit(){
    const f=form,value=k=>f[k].input.value;
    f.error.textContent='';
    if(!value('host').trim()){f.error.textContent='Введите IP-адрес VPS.';return;}
    if(f.byKey&&!value('key').trim()){f.error.textContent='Вставьте ключ или выберите файл.';return;}
    if(!f.byKey&&!value('password')){f.error.textContent='Введите пароль.';return;}
    const data={host:value('host'),port:value('port'),user:value('user')};
    if(f.byKey)Object.assign(data,{privateKey:value('key'),passphrase:value('passphrase'),sudo:value('sudo')});
    else data.password=value('password');
    progress();
    const current=run;
    try{await vps.start(data);}catch(e){
      if(run===current)finish({state:'error',message:'Программа игры не отвечает. Перезапустите её.'});
      return;
    }
    if(run===current)watch(current);
  }

  let logNode=null,area=null,shown='';
  function progress(){
    logNode=el('ol');area=el('div');shown='';
    logNode.setAttribute('aria-live','polite');
    previous=()=>{vps.cancel().catch(()=>{});setup();};
    screen('Установка на VPS',closeButton(),el('section',{},logNode),area);
    area.append(row(action('Отмена',()=>previous())));
  }
  async function watch(current){
    let s;
    try{s=await vps.status();}catch(e){s=null;}
    if(run!==current)return;
    if(s){
      const steps=s.log||[];
      while(logNode.children.length<steps.length)
        logNode.append(el('li',{textContent:steps[logNode.children.length]}));
      if(s.state==='confirm'&&shown!=='confirm'){shown='confirm';confirm(s);}
      if(s.state==='running'&&shown==='confirm'){
        shown='';area.replaceChildren(row(action('Отмена',()=>previous())));
      }
      if(['done','closed','error','idle'].includes(s.state)){finish(s);return;}
    }
    timer=setTimeout(()=>watch(current),400);
  }
  function confirm(s){
    const reply=yes=>{area.replaceChildren(note('Продолжаю…'));vps.answer(yes).catch(()=>{});};
    area.replaceChildren(el('section',{},
      el('h3',{textContent:s.changed?'Отпечаток сервера изменился':'Первое подключение к этому серверу'}),
      note(s.changed?'Так бывает после переустановки VPS. Если вы её не делали, не продолжайте: пароль может попасть к постороннему.':
        'Если хостер показывает отпечаток SSH в панели, сравните его с этим. Логин и пароль ещё не отправлены.',s.changed?'bad':''),
      el('p',{class:'note'},el('code',{textContent:s.fingerprint})),
      row(action(s.changed?'Сервер переустановлен, продолжить':'Доверять и продолжить',()=>reply(true),s.changed?'':'main'),
        action('Не подключаться',()=>reply(false)))));
  }
  function finish(s){
    if(s.state==='done'||s.state==='closed'){
      saveServer(s.address,s.key);form=null;
      previous=()=>home();
      const state=note(s.message,s.state==='done'?'good':'bad');
      const ready=()=>area.replaceChildren(el('section',{},note('Сервер готов. Можно создавать комнату.','good')),
        row(action('Создать комнату',()=>{const v=server;close();lan.hostOnline(v.address,v.key);},'main'),action('Готово',()=>home())));
      if(s.state==='done'){ready();return;}
      area.replaceChildren(el('section',{},state),row(action('Проверить связь',async()=>{
        state.className='note';state.textContent='Проверяю…';
        let error='Не удалось выполнить проверку.';
        try{error=(await vps.check(server.address,server.key)).error;}catch(e){/* Keep the message. */}
        if(error){state.className='note bad';state.textContent=error+' Откройте входящий TCP 34719 в панели хостера.';}
        else ready();
      },'main'),action('Позже',()=>home())));
      return;
    }
    area.replaceChildren(el('section',{},note(s.message||'Установка прервана.','bad')),
      row(action('Изменить данные',setup,'main'),action('Закрыть',()=>home())));
  }

  // Keep in sync with server/README.md.
  const SPEC=[
    ['Операционная система','Ubuntu 24.04 LTS. Подойдут Ubuntu 22.04 и Debian 12. Windows Server не подходит.'],
    ['IP-адрес','Отдельный публичный IPv4, постоянный. Не подойдут тарифы «только IPv6» и «NAT / общий IP».'],
    ['Процессор','1 vCPU, x86-64 или ARM'],
    ['Память','1 ГБ, минимум 512 МБ'],
    ['Диск','10 ГБ'],
    ['Сеть','От 100 Мбит/с, трафик от 100 ГБ в месяц (час боя вчетвером — до 1 ГБ)'],
    ['Виртуализация','KVM'],
    ['Доступ','SSH, логин root или пользователь с sudo. Пароль или ключ.'],
    ['Открытые порты','TCP 22 для установки и TCP 34719 для игры'],
    ['Расположение','Ближе к игрокам, лучше в том же регионе']
  ];
  function guide(from){
    previous=()=>from();
    screen('Какой VPS арендовать',closeButton(),el('section',{},
      note('Сервер только передаёт данные между игроками, сам бой считает компьютер ведущего. Поэтому хватает самого младшего тарифа.'),
      el('table',{style:'margin-top:10px'},...SPEC.map(([k,v])=>el('tr',{},el('td',{textContent:k}),el('td',{textContent:v}))))),
      el('section',{},el('h3',{textContent:'Что сделать'}),el('ol',{},
        ...['Арендуйте VPS с этими параметрами и дождитесь письма с IP, логином и паролем.',
          'Если в панели хостера есть файрвол или группы безопасности, разрешите входящий TCP 34719.',
          'В ПК-версии игры откройте «Через интернет», затем «Установить на VPS» и введите данные.',
          'Создайте комнату и отправьте друзьям приглашение.'].map(t=>el('li',{textContent:t})))),
      row(action('Назад',()=>from())));
  }
  return {available,open,back,copy,parseInvite,parseServer};
})();
