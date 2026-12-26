/*
 * Cities: Skylines II UI Module
 * Id: DemandBusLines
 * Author: 侯安侯安
 * Version: 0.11.0
 * Dependencies:
 */

const { createElement: h, useEffect, useMemo, useRef, useState } = window.React;
const { bindValue, trigger, useValue } = window["cs2/api"];
const { useLocalization } = window["cs2/l10n"];
const group = "demandBusLines";
const availableBinding = bindValue(group, "available", false);
const localeBinding = bindValue(group, "locale", "zh-HANS");
const stateBinding = bindValue(group, "state", "{}");
const settingsBinding = bindValue(group, "settings", "[]");
const previewMapBinding = bindValue(group, "previewMap", "{}");
const previewScenarioBinding = bindValue(group, "previewScenario", "{}");
const settingFeedbackBinding = bindValue(group, "settingFeedback", "{}");
const vehicleModelsBinding = bindValue(group, "vehicleModels", "[]");
const stopModelsBinding = bindValue(group, "stopModels", "[]");
const hubChoicesBinding = bindValue(group, "hubChoices", "[]");

const selectionBinding = bindValue(group, "selection", "{}");
const lineSelectionBinding = bindValue(group, "lineSelection", "{}");
let lineSelectionRequest = 0;
const operationsBinding = bindValue(group, "operations", "[]");

const passengerSeriesBinding = bindValue(group,"passengerSeries","{}");
const automationBinding = bindValue(group, "automation", "{}");

// Language order: Simplified Chinese, Traditional Chinese, English, German, Russian, Korean, Japanese, Brazilian Portuguese.
const copy = {
    opsNotSynced: ["仍用原价","先前的票價","Previous fare","Bisheriger Fahrpreis","Прежний тариф","이전 운임","現在適用中の運賃","Tarifa anterior"],
    opsPaused: ["继续运行模拟后，才会更新配车和载客率。","繼續模擬後，才會更新配車和載客率。","Resume the simulation to update fleet and occupancy.","Simulation fortsetzen, um Fahrzeugzahlen und Auslastung zu aktualisieren.","Возобновите симуляцию, чтобы обновить число автобусов и заполняемость.","시뮬레이션을 재개하면 배차와 차량 탑승률이 갱신됩니다.","シミュレーションを再開すると、配車台数と乗車率が更新されます。","Retome a simulação para atualizar a frota e a ocupação."],
    fleetCapHeading: ["自动配车上限","自動配車上限","Automatic fleet limit","Obergrenze für automatische Zuteilung","Лимит автобусов при автоматическом распределении","자동 배차 상한","自動配車の上限","Limite da frota automática"],
    fleetCapField: ["最多自动配车","最多自動配車","Maximum automatic fleet","Höchstzahl automatisch zugeteilter Busse","Максимум автобусов при автоматическом распределении","자동 배차 최대 차량 수","自動配車の最大車両数","Máximo de ônibus na distribuição automática"],
    fleetCapUnlimited: ["按线路长度自动限制","依路線長度自動限制","Automatic limit by route length","Limit nach Linienlänge","Лимит по длине маршрута","노선 길이에 따른 상한","路線長に応じた上限","Limite pela extensão da linha"],
    fleetCapHint: ["填 0 按全程每 750 米 1 辆向上取整，默认上限为 2–32 辆。正数替代此上限，只影响昼夜自动调车。","填 0 依全程每 750 公尺 1 輛無條件進位，預設上限為 2–32 輛。正數取代此上限，只影響日夜自動配車。","Enter 0 for one bus per 750 m of the full loop, rounded up (limit of 2–32). A positive value overrides this limit for adaptive service day and night.","0 setzt das Limit auf einen Bus je angefangene 750 m der gesamten Runde (2–32). Positive Werte ersetzen es im automatischen Betrieb bei Tag und Nacht.","0 — один автобус на каждые начатые 750 м полного круга (лимит от 2 до 32). Положительное число заменяет лимит для авторежима днём и ночью.","0을 입력하면 순환 거리 750m당 1대로 올림합니다(상한 2~32대). 양수를 입력하면 주야간 자동 배차에 해당 상한을 대신 적용합니다.","0 の場合は全周 750 m ごとに 1 台として切り上げます（上限 2～32 台）。正の値で昼夜の自動配車の上限を上書きします。","Com 0, o limite é de um ônibus por 750 m da volta completa, arredondado para cima (2 a 32). Um valor positivo substitui o limite automático de dia e de noite."],
    fleetCapCount: ["最多 {n} 辆","最多 {n} 輛","Up to {n} buses","Bis zu {n} Busse","До {n} автобусов","최대 {n}대","最大 {n} 台","Até {n} ônibus"],
    fleetCapSave: ["保存配车上限","儲存配車上限","Save fleet limit","Obergrenze speichern","Сохранить лимит автобусов","배차 상한 저장","配車上限を保存","Salvar limite da frota"],
    fleetCapBad: ["请输入 0–10000 的整数。","請輸入 0–10000 的整數。","Enter a whole number from 0 to 10000.","Geben Sie eine ganze Zahl von 0 bis 10000 ein.","Введите целое число от 0 до 10000.","0부터 10000까지의 정수를 입력하세요.","0 から 10000 までの整数を入力してください。","Digite um número inteiro de 0 a 10000."],
    fleetCapInactive: ["选择“按客流增减”后，这个上限才会生效。固定配车仍使用你设的车辆数。","選擇“按客流增減”後，這個上限才會生效。固定配車仍使用你設的車輛數。","This limit takes effect in adaptive mode. Fixed fleets keep the target you set.","Die Obergrenze gilt bei bedarfsgerechter Zuteilung. Bei fester Fahrzeugzahl bleibt Ihr Zielwert bestehen.","Лимит действует при распределении по спросу. Фиксированное число автобусов остаётся заданным вами.","이 상한은 수요에 따른 배차에 적용됩니다. 고정 배차의 목표 대수는 그대로 유지됩니다.","上限は需要に応じた配車に適用されます。固定配車では指定した台数を維持します。","O limite vale no modo adaptativo. A frota fixa mantém a meta que você definiu."],
    fleetDayNight: ["白天 06:00–22:00，夜间 22:00–06:00。“按客流增减”会用当前时段的配车基础，再参考实时客流和昨天这个时间。","白天 06:00–22:00，夜間 22:00–06:00。依需求自動配車會參考現時段的計畫、即時客流與前一天同時段的記錄。","Day: 06:00–22:00. Night: 22:00–06:00. Adaptive dispatch starts from the current period's plan, then uses current ridership and the same time yesterday.","Tag: 06:00–22:00. Nacht: 22:00–06:00. Die bedarfsgerechte Zuteilung nutzt den Plan für diese Zeit, das aktuelle Fahrgastaufkommen und die Werte von gestern zur selben Uhrzeit.","День: 06:00–22:00. Ночь: 22:00–06:00. При распределении по спросу учитываются план на текущее время суток, текущий поток и данные за тот же час вчера.","주간 06:00–22:00 · 야간 22:00–06:00. 수요에 따른 배차는 현재 시간대 계획, 현재 승객 수, 전날 같은 시간대의 기록을 함께 반영합니다.","昼間 06:00–22:00 · 夜間 22:00–06:00。需要に応じた配車では、現在の時間帯の計画と、現在および前日の同時刻の利用状況を使います。","Dia: 06:00–22:00. Noite: 22:00–06:00. A distribuição adaptativa considera o plano do período, a demanda atual e o movimento no mesmo horário de ontem."],
    opsFleetLine: ["本线如何参与全市调车","這條路線如何參與全市配車","City allocation on this line","Stadtweite Zuteilung für diese Linie","Городское распределение для этой линии","이 노선의 시 전체 차량 배분","この路線の市内バス配分","Distribuição municipal nesta linha"],
    opsNoShare: ["单独调车","單獨調車","Dispatch separately","Busse separat zuteilen","Распределять автобусы отдельно","별도로 배차","個別に配車","Distribuir ônibus separadamente"],
    opsNoShareTip: ["按本线客流调车，不与其他线路分配剩余车辆。","依這條路線的客流配車，分開計算全市的剩餘車輛。","Adjust this line independently of the shared fleet.","Die Fahrzeugzahl dieser Linie unabhängig vom stadtweiten Bestand regeln.","Подбирайте число автобусов на этой линии независимо от общего парка.","시 전체 차량 배분과 별도로 이 노선의 차량 수를 조절합니다.","市内全体の配車枠と切り離して、この路線の台数を調整します。","Ajusta a frota desta linha separadamente da distribuição municipal."],
    opsNotSharing: ["全市调车未开启，或本线未选择按客流增减。设置将在两者开启后生效。","開啟全市配車，並在這條路線選擇「依客流增減」後，才會套用這項設定。","Enable city balancing and adaptive service for this setting to take effect.","Aktivieren Sie die stadtweite und die bedarfsgerechte Zuteilung, damit diese Einstellung greift.","Включите городское распределение и режим по спросу, чтобы применить эту настройку.","이 설정을 적용하려면 시 전체 차량 배분과 수요에 따른 배차를 켜세요.","市内配分と需要に応じた配車を有効にすると、この設定が適用されます。","Ative a distribuição municipal e o modo adaptativo para aplicar esta opção."],
    opsReviewSteps: ["撤线前复核 {v}/12 次","撤線前複查 {v}/12 次","Withdrawal checks {v}/12","Prüfungen vor Einstellung der Linie: {v}/12","Проверки перед снятием линии: {v}/12","노선 폐지 검토 {v}/12","廃止前の確認 {v}/12","Verificações antes da remoção: {v}/12"],
    opsSkipHand: ["本线由玩家管理，单独改价或选择跟随全市。","這條路線由玩家管理。可自行設定票價或沿用全市票價。","Player line. Set a fare or use the city fare.","Spielerlinie. Sie können einen eigenen oder den stadtweiten Fahrpreis nutzen.","Линия игрока. Укажите свой тариф или примените городской.","플레이어가 만든 노선입니다. 개별 운임이나 시 공통 운임을 설정할 수 있습니다.","プレイヤーが作成した路線です。個別運賃か市共通運賃を選べます。","Linha criada pelo jogador. Defina uma tarifa própria ou use a tarifa municipal."],
    opsChangeCount: ["改价后仍可在线路管理中单独修改。","改價後仍可在路線管理中單獨修改。","You can still change individual fares under Lines.","Einzelne Fahrpreise lassen sich weiterhin unter „Linien“ ändern.","Индивидуальные тарифы можно изменить в разделе «Линии».","노선 메뉴에서 개별 운임을 계속 변경할 수 있습니다.","路線画面で個別運賃を引き続き変更できます。","Você ainda pode alterar as tarifas individuais em Linhas."],
    hubSeparate: ["枢纽专线独立规划，只追加你选中的专线。","轉運站專線獨立規劃，只追加你選中的專線。","Plan shuttles separately. Only selected shuttles are added.","Planen Sie Zubringer zu Verkehrsknoten getrennt. Nur ausgewählte Linien werden angelegt.","Планируйте маршруты к пересадочным узлам отдельно. Будут добавлены только выбранные линии.","교통 거점 연결 노선을 따로 계획합니다. 선택한 노선만 추가됩니다.","交通拠点への連絡路線を別に計画できます。選んだ路線だけを追加します。","Planeje separadamente as linhas de ligação a terminais. Só as linhas selecionadas serão criadas."],
    hubPreviewAction: ["预览枢纽专线","預覽接駁專線","Preview shuttles","Zubringer ansehen","Предпросмотр маршрутов к узлам","거점 연결 노선 미리보기","連絡路線をプレビュー","Visualizar linhas de ligação"],
    hubBuildAction: ["生成所选 {n} 条枢纽专线","建立選取的 {n} 條接駁專線","Build {n} selected shuttles","{n} ausgewählte Zubringer anlegen","Создать выбранные линии к узлам: {n}","선택한 거점 연결 노선 {n}개 생성","選んだ連絡路線 {n} 本を作成","Criar {n} linhas de ligação selecionadas"],
    hubPreviewHeading: ["枢纽专线预览","接駁專線預覽","Shuttle preview","Vorschau der Zubringer","Маршруты к узлам · Предпросмотр","거점 연결 노선 미리보기","連絡路線のプレビュー","Prévia das linhas de ligação"],
    hubEditTerminals: ["更改枢纽","更換轉運站","Change hubs","Verkehrsknoten wechseln","Сменить пересадочные узлы","교통 거점 변경","交通拠点を変更","Trocar terminais"],
    hubRegular: ["规划普通线路","規劃普通路線","Plan regular routes","Reguläre Linien planen","Планировать обычные маршруты","일반 노선 계획","一般路線を計画","Planejar linhas regulares"],
    hubDraftNotice: ["当前预览会被替换。已生成的线路会保留。","這會取代目前的預覽。已建立的路線會保留。","The current preview will be replaced. Built routes are retained.","Die aktuelle Vorschau wird ersetzt. Bereits angelegte Linien bleiben bestehen.","Текущий предпросмотр будет заменён. Созданные линии сохранятся.","현재 미리보기는 바뀌며, 이미 만든 노선은 유지됩니다.","現在のプレビューを入れ替えます。作成済みの路線は残ります。","A prévia atual será substituída. As linhas já criadas serão mantidas."],
    hubWait: ["正在计算另一份方案。你仍可以选择枢纽，完成后再预览。","正在計算另一份方案。你仍可以選擇轉運站，完成後再預覽。","A plan is running. You can choose hubs now and preview when it finishes.","Eine Planung läuft bereits. Wählen Sie jetzt die Knoten und öffnen Sie danach die Vorschau.","Расчёт уже запущен. Выберите узлы сейчас и откройте предпросмотр после его завершения.","노선 계획을 계산 중입니다. 지금 거점을 선택하고 계산이 끝나면 미리 볼 수 있습니다.","計画を計算中です。先に交通拠点を選び、計算後にプレビューできます。","Já há um cálculo em andamento. Escolha os terminais agora e abra a prévia quando ele terminar."],
    hubSwapWait: ["请先决定保留还是恢复正在试运行的线路。","請先決定要保留試營運路線，還是恢復原有路線。","Keep or restore the trial lines first.","Zuerst die Testlinien übernehmen oder das vorige Netz wiederherstellen.","Сначала сохраните тестовые линии или восстановите прежнюю сеть.","먼저 시험 운행 노선을 유지할지, 기존 노선을 복원할지 결정하세요.","先に試験路線を採用するか、元の路線を復元してください。","Mantenha as linhas em teste ou restaure as anteriores primeiro."],
    hubSelectFirst: ["先选择至少一个枢纽。","先選擇至少一個轉運站。","Choose at least one hub.","Mindestens einen Verkehrsknoten auswählen.","Выберите хотя бы один пересадочный узел.","교통 거점을 하나 이상 선택하세요.","交通拠点を 1 つ以上選んでください。","Escolha pelo menos um terminal."],
    hubNoRoutes: ["没有可生成的枢纽专线。请查看下方原因。","目前無法建立接駁專線。請查看下方原因。","No shuttle can be built. See the reasons below.","Es lässt sich kein Zubringer anlegen. Die Gründe stehen unten.","Не удалось создать ни одной линии к узлу. Причины указаны ниже.","만들 수 있는 거점 연결 노선이 없습니다. 아래에서 이유를 확인하세요.","作成できる連絡路線はありません。理由は下に表示されます。","Não foi possível criar linhas de ligação. Consulte os motivos abaixo."],
    boardingHeading: ["全市公交乘车人次","全市公車搭乘人次","Citywide bus boardings","Buseinstiege in der ganzen Stadt","Посадки в автобусы по всему городу","시 전체 버스 승차 건수","市内全体のバス乗車回数","Embarques em ônibus na cidade"],
    boardingDay: ["每日","每日","Daily","Täglich","По дням","일별","日別","Diário"],
    boardingWeek: ["每周","每週","Weekly","Wöchentlich","По неделям","주별","週別","Semanal"],
    boardingMonth: ["每月","每月","Monthly","Monatlich","По месяцам","월별","月別","Mensal"],
    boardingLatest: ["最近一段 · {n} 人次","最近一期 · {n} 人次","Latest period · {n} boardings","Letzter Zeitraum · {n} Einstiege","Последний период · {n} посадок","최근 기간 · {n}회 승차","直近の期間 · {n} 回乗車","Último período · {n} embarques"],
    boardingSingleDay: ["每点合计 1 个游戏日 · 从早到晚","每個資料點合計 1 個遊戲日 · 由舊到新","Each point totals 1 in-game day · Oldest to newest","Jeder Punkt umfasst 1 Spieltag · Älteste Werte zuerst","Точка за 1 игровой день · От ранних данных к поздним","점 하나는 게임 내 1일 합계 · 오래된 기록부터","各点はゲーム内 1 日の合計 · 古い順","Cada ponto soma 1 dia de jogo · Do mais antigo ao mais recente"],
    boardingPeriod: ["每点合计 {n} 个游戏日 · 从早到晚","每個資料點合計 {n} 個遊戲日 · 由舊到新","Each point totals {n} in-game days · Oldest to newest","Jeder Punkt umfasst {n} Spieltage · Älteste Werte zuerst","Точка за {n} игровых дн. · От ранних данных к поздним","점 하나는 게임 내 {n}일 합계 · 오래된 기록부터","各点はゲーム内 {n} 日の合計 · 古い順","Cada ponto soma {n} dias de jogo · Do mais antigo ao mais recente"],
    boardingDescription: ["使用游戏的全市公交统计。换乘公交会再计一次。","採用遊戲的全市公車統計。轉乘另一班公車時會再計一次。","Uses citywide game statistics. Boarding another bus counts again.","Grundlage ist die Stadtstatistik des Spiels. Beim Umstieg in einen weiteren Bus zählt der Einstieg erneut.","По городской статистике игры. Пересадка в другой автобус считается новой посадкой.","게임의 시 전체 통계를 사용합니다. 다른 버스로 갈아타면 승차가 한 번 더 집계됩니다.","ゲーム内の市全体の統計です。別のバスに乗り継ぐと、乗車回数がもう 1 回加算されます。","Usa as estatísticas da cidade no jogo. Embarcar em outro ônibus conta novamente."],
    boardingNoData: ["没有完整的统计时段。继续运行城市后再看。","還沒有完整的統計時段。繼續模擬以收集資料。","No complete periods yet. Let the city run to collect data.","Noch kein vollständiger Zeitraum. Lassen Sie die Stadt weiterlaufen, um Daten zu sammeln.","Полных периодов ещё нет. Дайте городу поработать, чтобы накопить данные.","아직 집계가 끝난 기간이 없습니다. 도시를 더 실행해 데이터를 모으세요.","集計の終わった期間がありません。シミュレーションを進めてデータを集めてください。","Ainda não há períodos completos. Deixe a cidade rodar para coletar dados."],
    boardingCarHeading: ["私家车出行替代","自用車出行替代","Car trips replaced","Ersetzte Autofahrten","Замещение поездок на автомобиле","승용차 통행 대체","自家用車からバスへの転換","Viagens de carro substituídas"],
    boardingPoint: ["这一段 · {n} 人次","這一段 · {n} 人次","This period · {n} boardings","Dieser Zeitraum · {n} Einstiege","Этот период · {n} посадок","선택한 기간 · {n}회 승차","選択した期間 · {n} 回乗車","Neste período · {n} embarques"],
    boardingCars: ["游戏记录乘车人次，但无法确认乘客不用公交时会不会开车，所以暂不显示私家车替代率。","遊戲記錄搭車人次，但無法確認乘客不用公車時會不會開車，所以暫不顯示私家車替代率。","Boardings cannot reveal whether the passenger would otherwise drive. Car replacement is unavailable.","Aus den Einstiegen lässt sich nicht ableiten, wer sonst mit dem Auto gefahren wäre. Daher gibt es keine Zahl zu ersetzten Autofahrten.","По числу посадок нельзя узнать, кто иначе поехал бы на машине. Показатель замещения недоступен.","승차 기록만으로는 버스가 없을 때 승객이 승용차를 이용했을지 알 수 없습니다. 대체 통행 수는 제공되지 않습니다.","乗車回数からは、バスがなければ自家用車を使ったかどうかは分かりません。この指標は算出できません。","Os embarques não mostram quem teria ido de carro. Por isso, o total de viagens de carro substituídas não está disponível."],
    toolPlanning: ["规划工具","規劃工具","Planning tools","Planungsinstrumente","Инструменты планирования","계획 도구","プランニングツール","Ferramentas de planejamento"],
    toolCity: ["城市维护","城市維護","City maintenance","Wartung der Stadt","Городское техобслуживание","도시 정비","市街地整備","Manutenção da cidade."],
    autoChanges: ["线路改动与诊断","路線改動與診斷","Route changes and diagnostics","Routenänderungen und Diagnosen","Изменения маршрута и диагностика","경로 변경 및 진단","経路変更と診断","Mudanças de rota e diagnósticos."],
    autoHistory: ["检查时间与最近操作","檢查時間與最近操作","Checks and recent activity","Überprüfungen und aktuelle Aktivitäten","Проверки и недавняя деятельность","점검 결과와 최근 활동","チェックや最近の活動","Verificações e atividade recente."],
    routeSelectHint: ["点线路看地图 · 勾选决定是否生成","點選路線查看 · 勾選要建立的路線","Select a line to view it · Check it to build","Linie zum Anzeigen anklicken · Zum Anlegen auswählen","Нажмите на линию для просмотра · Отметьте её для создания","노선을 눌러 확인 · 만들 노선은 선택","路線をクリックして確認 · 選択した路線を作成","Clique na linha para ver · Marque para criar"],
    serviceFleetTitle: ["配车","車輛數量","Vehicle count","Anzahl der Busse","Число автобусов","버스 대수","バスの台数","Quantidade de ônibus"],
    serviceFareTitle: ["票价","票價","Fare","Fahrpreis","Тариф","운임","運賃","Preço da tarifa"],
    mapDragHint: ["拖动平移 · 滚轮缩放","拖動平移 · 滾輪縮放","Drag to pan · Scroll to zoom","Ziehen zum Verschieben · Scrollen zum Zoomen","Перетащите карту для перемещения · Прокрутите для масштаба","드래그하여 이동 · 스크롤하여 확대 또는 축소","ドラッグで移動 · スクロールで拡大・縮小","Arraste para mover · Role para ampliar ou reduzir"],
    mapFocusHint: ["仅显示所选线路和站点","僅顯示所選路線和站點","Showing the selected route and its stops","Ausgewählte Linie und ihre Haltestellen","Показаны выбранная линия и её остановки","선택한 노선과 정류장을 표시 중입니다","選んだ路線と停留所を表示しています","Mostrando a linha selecionada e suas paradas"],
    opsMain: ["自动化开关","自動化開關","Automation","Automatisierungstechnik","автоматизация","자동 운영","オートメーション","Automatização"],
    opsFares: ["全市票价","全市票價","City fares","Stadttarife","Городские тарифы","도시 요금","市内の運賃","Tarifa municipal"],
    opsFleet: ["车辆分配","車輛分配","Fleet allocation","Fahrzeugzuteilung","Распределение автобусов","차량 배분","車両の配分","Distribuição de ônibus"],
    opsReview: ["低客流线路","低客流路線","Low ridership","Geringes Fahrgastaufkommen","Низкий пассажиропоток","낮은 이용률","利用の少ない路線","Baixa demanda de passageiros"],
    opsCityPrice: ["新建线路票价","新建路線票價","New line fare","Fahrpreis für neue Linien","Тариф для новых линий","신규 노선 운임","新規路線の運賃","Tarifa para novas linhas"],
    opsCityTip: ["输入 0 为免费。已保护和试运行中的线路不参与批量改价。","輸入 0 可將票價設為免費。受保護及試營運中的路線不會一起改價。","Enter 0 for free rides. Protected lines and trials are excluded.","Betreten Sie 0 für kostenlose Fahrten. Geschützte Linien und Prüfungen sind ausgeschlossen.","Введите 0 для бесплатных поездок. Защищенные линии и испытания исключены.","무료 승차로 설정하려면 0을 입력하세요. 보호 중이거나 시험 운행 중인 노선은 일괄 운임 변경에서 제외됩니다.","無料乗車で0を入力してください。保護された行と試験は除外されます。","Use 0 para viagens gratuitas. Linhas protegidas e linhas em teste ficam de fora."],
    opsFuture: ["仅用于新建线路","僅用於新建路線","New lines only","Nur neue Linien","Только новые линии","새 노선만","新規路線のみ","Apenas linhas novas."],
    opsExisting: ["同步已有线路","同步已有路線","Apply to existing lines","Bewerben Sie bestehende Linien","Применяется к существующим линиям","기존 노선에 적용","既存路線に適用","Aplique-se às linhas existentes."],
    opsHand: ["包括玩家手绘线路","包括玩家手動建立路線","Include player-drawn lines","Selbst angelegte Linien einbeziehen","Включить линии игрока","플레이어가 만든 노선 포함","プレイヤー作成の路線を含める","Incluir linhas criadas pelo jogador"],
    opsOverride: ["覆盖单独定价","涵蓋單獨定價","Replace individual fares","Ersetzen Sie individuelle Tarife","Заменить индивидуальные тарифы","개별 운임도 변경","個別運賃も上書き","Substitua as tarifas individuais"],
    opsKeep: ["保留单独定价","保留單獨定價","Keep individual fares","Einzeltarife","Держите индивидуальные тарифы","개별 요금 유지","個別運賃を維持","Mantenha tarifas individuais."],
    opsMod: ["模组线路和已选择跟随的线路","模組路線和已選擇跟隨的路線","Managed and opted-in lines","Verwaltete und freigegebene Linien","Управляемые и подключённые линии","관리 중이거나 적용을 허용한 노선","管理中および適用を許可した路線","Linhas gerenciadas e autorizadas"],
    opsAllFree: ["设为免费","設為免費","Set free","Fahrten kostenlos machen","Сделать проезд бесплатным","무료로 설정","無料にする","Tornar as viagens gratuitas"],
    opsTarget: ["将调整 {n} 条已有线路，另有 {skip} 条保持原价。","將調整 {n} 條已有路線，另有 {skip} 條保持原價。","Apply to {n} existing lines. Leave {skip} unchanged.","Auf {n} bestehende Linien anwenden. {skip} bleiben unverändert.","Применить к существующим линиям: {n}. Без изменений: {skip}.","기존 노선 {n}개에 적용합니다. {skip}개는 변경하지 않습니다.","既存の {n} 路線に適用します。{skip} 路線は変更しません。","Aplicar a {n} linhas existentes. Manter {skip} sem alterações."],
    opsPriceApply: ["确认将 {n} 条线路改为 {p}，之后新建线路也用此票价。","確認將 {n} 條路線改為 {p}，之後新建路線也用此票價。","Set {n} lines and new lines to {p}?","Fahrpreis für {n} Linien und neue Linien auf {p} setzen?","Установить тариф {p} для выбранных линий ({n}) и для новых линий?","노선 {n}개와 앞으로 만들 노선의 운임을 {p}(으)로 설정할까요?","選択した {n} 路線と今後作成する路線の運賃を {p} にしますか？","Definir a tarifa de {n} linhas e das novas linhas como {p}?"],
    opsApply: ["应用票价设置","應用票價設定","Apply fare settings","Fahrpreiseinstellungen übernehmen","Применять настройки тарифа","운임 설정 적용","運賃設定を適用","Aplique as configurações da tarifa."],
    opsDo: ["确认改价","確認改價","Confirm fares","Bestätigen Sie Tarife","Подтвердить тарифы","운임 적용 확인","運賃確認","Confirmar tarifas."],
    opsConfirm: ["已确认 {ok} 条 · 等待游戏确认 {wait} 条 · 未确认 {fail} 条","已確認 {ok} 條 · 等待遊戲確認 {wait} 條 · 未確認 {fail} 條","Confirmed {ok} · Pending {wait} · Unconfirmed {fail}","Bestätigt {ok} · Ausstehend {wait} · Unbestätigt {fail}","Подтверждены {ok} · Ожидают {wait} · Не подтверждены {fail}","확인 {ok} · 대기 {wait} · 미확인 {fail}","確認済み {ok} · 待機中 {wait} · 未確認 {fail}","Confirmado {ok} · Pendente {wait} · Não confirmado {fail}"],
    opsLocal: ["单独定价","單獨定價","Individual fare","Eigener Fahrpreis","Индивидуальный тариф","개별 운임","個別運賃","Tarifa individual"],
    opsLinked: ["跟随全市","跟隨全市","City fare","Stadtweiter Fahrpreis","Городской тариф","시 공통 운임","市共通運賃","Tarifa municipal"],
    opsBack: ["改用全市票价 {p}","改用全市票價 {p}","Use city fare {p}","Stadt Tarif {p} verwenden","Используйте городской тариф {p}","시 공통 운임 {p} 적용","市の共通運賃 {p} を使う","Use a tarifa da cidade {p}."],
    opsLocalTip: ["单独设置的票价优先于全市票价。批量调价会默认保留它。","個別設定的票價優先於全市票價。全市批次調價時預設保留。","An individual fare takes priority over the city fare. Citywide fare changes keep it by default.","Der Linienfahrpreis hat Vorrang vor dem Stadttarif. Bei stadtweiten Änderungen bleibt er standardmäßig bestehen.","Индивидуальный тариф важнее общегородского. При изменении тарифа по городу он по умолчанию сохраняется.","이 노선에 따로 정한 운임이 시 공통 운임보다 우선합니다. 시 전체 운임을 변경할 때도 기본적으로 유지됩니다.","個別運賃は市の共通運賃より優先されます。市全体で運賃を変えるときも、初期設定では維持されます。","A tarifa da linha tem prioridade sobre a tarifa da cidade. Alterações gerais preservam essa tarifa por padrão."],
    opsCapacity: ["车场总容量","車場總容量","Total depot capacity","Gesamtkapazität der Busdepots","Общая вместимость автобусных депо","버스 차고지 전체 수용량","バス車庫の総容量","Capacidade total das garagens de ônibus"],
    opsReserve: ["手动及其他线路预留","手動及其他路線預留","Manual and other lines","Für manuelle und andere Linien reserviert","Резерв для ручных настроек и других линий","수동 배차 및 기타 노선에 배정","手動配車・その他の路線の確保台数","Reserva para linhas manuais e demais linhas"],
    opsNeed: ["计划需要","計劃需要","Needed","Benötigt","Потребность","필요 대수","必要台数","Necessários"],
    opsGive: ["分配目标","分配目標","Allocated","Zuteilungsziel","Выделено автобусов","배분 목표","配分目標","Meta de distribuição"],
    opsNeedMore: ["还缺 {n} 辆。优先保证各线基本班次，实际派车由游戏决定。","還缺 {n} 輛。優先保證各線基本班次，實際派車由遊戲決定。","Short by {n} buses. Minimum service takes priority. The game dispatches vehicles.","Es fehlen {n} Busse. Die Mindestversorgung hat Vorrang. Das Spiel teilt Fahrzeuge zu.","Не хватает автобусов: {n}. Приоритет у минимального обслуживания. Автобусы выпускает игра.","버스 {n}대가 부족합니다. 최소 운행을 우선하며 실제 배차는 게임이 처리합니다.","バスが {n} 台不足しています。最低限の運行を優先し、実際の配車はゲームが行います。","Faltam {n} ônibus. O atendimento mínimo vem primeiro. O jogo faz o despacho."],
    opsSupplyOk: ["容量足够。这里显示计划配车，实际到位数量见线路管理。","車庫容量足以支援配車目標。請到「路線管理」查看實際分配的車輛。","Capacity covers targets. Check assigned buses under Lines.","Genug Kapazität für die Zielwerte. Unter „Linien“ stehen die zugeteilten Busse.","Вместимости хватает для целевых показателей. Назначенные автобусы видны в разделе «Линии».","차량 배분 목표를 충족할 수 있습니다. 실제 배정 차량은 노선 메뉴에서 확인하세요.","目標台数を満たせます。配車済みのバスは路線画面で確認してください。","Há capacidade para as metas. Confira os ônibus alocados em Linhas."],
    opsWaitData: ["等待正常运营数据，请让游戏继续运行。","等待正常營運資料，請讓遊戲繼續執行。","Waiting for service data. Resume the simulation.","Warten auf Servicedaten. Wiederaufnahme der Simulation.","В ожидании служебных данных.","서비스 데이터에 대한 대기. 시뮬레이션을 재개합니다.","サービスデータの待ち時間。シミュレーションを再開します。","Esperando por dados de serviço."],
    opsShare: ["按全市客流分配车辆","按全市客流分配車輛","Balance vehicles across the city","Busse stadtweit verteilen","Распределять автобусы по городу","시 전체 차량 배분","市内全体でバスを配分","Distribuir ônibus pela cidade"],
    opsShareTip: ["先预留固定配车，再给持续排队且拥挤的线路分车。只调整采用客流调车的线路。","先預留固定配車，再給持續排隊且擁擠的路線分車。只調整採用客流調車的路線。","Reserve fixed fleets first. Prioritize queues and crowded buses on adaptive lines only.","Feste Fahrzeugzahlen zuerst reservieren. Wartende und volle Busse haben nur bei bedarfsgerechten Linien Vorrang.","Сначала резервируются автобусы для линий с фиксированным парком. Очереди и переполнение влияют только на линии с распределением по спросу.","고정 배차 차량을 먼저 확보합니다. 수요에 따라 배차하는 노선만 대기열과 만차를 배분에 반영합니다.","固定配車の台数を先に確保します。待ち列と混雑による優先配分は、需要に応じた路線だけに適用します。","Reserve primeiro as frotas fixas. Dê prioridade a filas e lotação apenas nas linhas adaptativas."],
    opsCost: ["节约车辆","節約車輛","Use fewer buses","Verwenden Sie weniger Busse","меньше автобусов","운행 차량 절약","少ない台数で運行","Use menos ônibus."],
    opsEven: ["均衡","均衡","Balanced","Ausgewogene Verteilung","сбалансированный","균형 배분","バランス重視","Equilibrado"],
    opsRiders: ["减少等待","減少等待","Shorter waits","Kürzere Wartezeiten","Более короткое ожидание","대기 시간 단축","短い待ち時間","Esperas mais curtas."],
    opsTargetLoad: ["按约 {n}% 的车辆载客率估算配车。目标越低，预留空位越多。","依約 {n}% 的車輛載客率估算配車。目標越低，預留空位越多。","Aim for about {n}% occupancy. Lower targets allow more spare room.","Etwa {n} % Auslastung anstreben. Niedrigere Werte lassen mehr Platz frei.","Целевая заполняемость около {n}%. Меньшее значение оставляет больше свободных мест.","목표 차량 탑승률은 약 {n}%입니다. 목표가 낮을수록 차량에 여유 공간이 늘어납니다.","乗車率の目標は約 {n}% です。低くすると車内にゆとりができます。","Busque uma ocupação de cerca de {n}%. Metas menores deixam mais espaço livre."],
    opsLineShare: ["需求 {need} 辆 · 分配 {given} 辆","需求 {need} 輛 · 分配 {given} 輛","Requested {need} buses · Allocated {given}","Ersucht {need} Busse · Allocated {given}","Запрошенные {need} автобусы · Выделено {given}","예약 {need} 버스 · 할당 {given}","{need} バス・割り当て {given}","Solicitado {need} ônibus alocados {given}"],
    opsDispatchOff: ["目前没有可自动调车的线路。请在自动化开关或线路操作中选择按客流增减。","目前沒有可自動調車的路線。請在自動化開關或路線操作中選擇按客流增減。","No adaptive lines. Choose adaptive dispatch in Automation or Line actions.","Keine Linie mit bedarfsgerechter Zuteilung. Aktivieren Sie sie unter „Automatik“ oder in den Linienaktionen.","Нет линий с распределением по спросу. Включите его в автоматике или в действиях для линии.","수요에 따라 배차하는 노선이 없습니다. 자동화나 노선 관리에서 해당 배차를 켜세요.","需要に応じて配車する路線がありません。自動化または路線の操作から有効にしてください。","Nenhuma linha em modo adaptativo. Ative o modo em Automação ou nas ações da linha."],
    opsLowMode: ["客流持续偏低时","客流持續偏低時","When ridership stays low","Wenn die Nachfrage länger niedrig bleibt","При длительном низком спросе","이용률이 계속 낮을 때","利用が少ない状態が続くとき","Quando a demanda continuar baixa"],
    opsIgnore: ["不处理","不處理","Do nothing","Keine Maßnahme","Ничего не делать","조치하지 않음","対処しない","Não intervir"],
    opsWarn: ["只提醒","只提醒","Notify only","Nur Hinweis","Только уведомлять","알림만 받기","通知のみ","Apenas notificar"],
    opsReduce: ["自动减车","自動減車","Reduce vehicles","Weniger Busse einsetzen","Сократить число автобусов","감차","減便","Reduzir o número de ônibus"],
    opsReplace: ["减车并检查能否撤线","減車並檢查能否撤線","Reduce and review for withdrawal","Busse reduzieren und Einstellung prüfen","Сократить число автобусов и проверить возможность снятия линии","감차 후 노선 폐지 검토","減便し、路線の廃止を検討","Reduzir a frota e avaliar a remoção"],
    opsLow0: ["保留记录，不执行低客流处理。已开启的按客流调车仍会运行。","保留記錄，不執行低客流處理。已開啟的按客流調車仍會執行。","Record usage without changing service.","Nehmen Sie die Nutzung auf, ohne den Dienst zu ändern.","Собирать данные об использовании линии без автоматического вмешательства.","서비스 변경 없이 사용 기록.","サービスを変更することなく、記録的な利用。","Gravar o uso sem mudar de serviço."],
    opsLow1: ["只列出需要关注的线路，交给你决定。","只列出需要關注的路線，交給你決定。","Flag lines for your review only.","Flaggenlinien nur für Ihre Bewertung.","Флаговые линии только для вашего обзора.","이용률이 낮은 노선을 표시합니다. 조치는 직접 결정하세요.","利用の少ない路線を表示します。対応はプレイヤーが決めます。","Linhas de bandeira só para sua crítica."],
    opsLow2: ["仅对按客流调车的线路减车，客流恢复后再加车。","僅對按客流調車的路線減車，客流恢復後再加車。","Trim adaptive fleets only. Restore service when demand returns.","Nur bei bedarfsgerecht betriebenen Linien Busse abziehen. Sobald die Nachfrage zurückkehrt, die Bedienung wiederherstellen.","Сокращает число автобусов только на линиях с распределением по спросу. При возвращении спроса обслуживание восстанавливается.","수요에 따라 배차하는 노선만 감차합니다. 수요가 회복되면 운행 수준을 복원합니다.","需要に応じて配車する路線だけ減便します。需要が戻ったら運行本数を戻します。","Reduza apenas a frota das linhas com ajuste pela demanda. Restabeleça o serviço quando a demanda voltar."],
    opsLow3: ["按客流调车的线路先减车。另一条线能按原顺序接替全部站点，才考虑撤线。","按客流調車的路線先減車。另一條線能按原順序接替全部站點，才考慮撤線。","Reduce first. Consider withdrawal only if another line serves every stop in order.","Zuerst Busse reduzieren. Einstellung nur prüfen, wenn eine andere Linie alle Haltestellen in gleicher Reihenfolge bedient.","Сначала сократить число автобусов. Снятие возможно, только если другая линия проходит все остановки в том же порядке.","먼저 감차합니다. 다른 노선이 모든 정류장을 같은 순서로 정차하는 경우에만 폐지를 검토합니다.","先に減便します。同じ順序ですべての停留所に停車する別路線がある場合に限り、廃止を検討します。","Reduza a frota primeiro. Só avalie a remoção se outra linha atender todas as paradas na mesma ordem."],
    opsAutoRemove: ["允许自动撤线","允許自動撤除路線","Allow automatic line removal","Automatische Linienstilllegung erlauben","Разрешить автоматическое закрытие линий","노선 자동 폐지 허용","路線の自動廃止を許可","Permitir a remoção automática de linhas"],
    opsRemoveNote: ["只有已授权自动撤线、按客流调车的线路才会被撤除。同一替代线需通过 12 次连续检查。面板必须关闭，原线路车上和站台均无人。撤线不可撤销，公交站会保留。","只有已授權自動撤除、依客流配車的路線才會被撤除。同一替代路線須通過 12 次連續檢查。面板必須關閉，原路線車上和站牌都沒有乘客。撤除無法復原，公車站會保留。","Automatic line removal applies only to lines with demand-based dispatch and permission to remove them. The same replacement must pass 12 consecutive checks. The panel must be closed and no passengers may be on board or waiting for the original line. Removal is permanent. Bus stops stay.","Nur Linien mit bedarfsgerechter Zuteilung und erlaubter automatischer Stilllegung kommen infrage. Dieselbe Ersatzlinie muss 12 Prüfungen in Folge bestehen. Das Fenster muss geschlossen sein, und auf der betroffenen Linie darf niemand mitfahren oder warten. Die Stilllegung ist endgültig. Die Haltestellen bleiben bestehen.","Автоматически закрываются только линии с распределением автобусов по спросу и разрешённым закрытием. Одна и та же замещающая линия должна пройти 12 проверок подряд. Панель должна быть закрыта. На исходной линии не должно быть пассажиров в автобусах и на остановках. Закрытие необратимо. Остановки сохраняются.","수요에 맞춘 배차와 자동 폐지가 모두 켜진 노선만 해당합니다. 같은 대체 노선이 12번 연속 검사를 통과해야 합니다. 창이 닫혀 있고 기존 노선의 차 안과 정류장에 승객이 없어야 합니다. 폐지는 되돌릴 수 없으며 정류장은 유지됩니다.","需要に応じた配車と自動廃止を有効にした路線だけが対象です。同じ代替路線が 12 回連続で確認を通過する必要があります。画面が閉じられ、元の路線に乗客も待ち客もいないときに実行します。廃止は取り消せません。バス停は残ります。","A remoção automática só se aplica às linhas com frota ajustada à demanda e permissão para excluir a linha. A mesma linha substituta precisa passar por 12 verificações consecutivas. O painel precisa estar fechado e a linha original não pode ter passageiros embarcados nem esperando nos pontos. A exclusão é permanente. Os pontos de ônibus ficam."],
    opsPartial: ["关闭时只提出建议，需逐线确认撤销。","關閉自動撤線時，每條路線都需要你確認才會停駛。","When off, removal requires your confirmation per line.","Bei ausgeschalteter Automatik müssen Sie jede Einstellung einer Linie einzeln bestätigen.","Если функция выключена, снятие каждой линии нужно подтвердить вручную.","자동 폐지를 끄면 노선마다 폐지를 직접 확인해야 합니다.","無効にすると、路線ごとに手動で廃止を確定する必要があります。","Com a remoção automática desativada, você precisa confirmar a remoção de cada linha."],
    opsAllow: ["同意自动撤线","同意自動撤線","Allow automatic withdrawal","Automatische Einstellung erlauben","Разрешить автоматическое снятие линий","자동 노선 폐지 허용","路線の自動廃止を許可","Permitir a remoção automática"],
    opsHour: ["{n} 小时","{n} 小時","{n} h","{n} Std.","{n} ч","{n}시간","{n} 時間","{n} h"],
    opsWindow: ["观察多久","觀察多久","Review period","Überprüfungszeitraum","Период обзора","이용률 검토 기간","利用状況を確認する期間","Período de revisão"],
    opsGrace: ["新线保护时间","新線保護時間","New line protection","Neuer Leitungsschutz","Новая линия защиты","신규 노선 보호 기간","新規路線の保護期間","Nova linha de proteção."],
    opsThreshold: ["平均载客率低于（%）","平均載客率低於（%）","Average occupancy below (%)","Mittlere Fahrzeugauslastung unter (%)","Средняя заполняемость ниже (%)","평균 차량 탑승률 미만 기준 (%)","この平均乗車率を下回る路線（%）","Ocupação média abaixo de (%)"],
    opsHourHint: ["按游戏内正常运营时间计算。断路、没有车或容量未知的记录不计。","按遊戲內正常營運時間計算。斷路、沒有車或容量未知的記錄不計。","Counts time in service. Broken routes, missing vehicles and unknown capacities are excluded.","Zählt Zeit im Dienst. Gebrochene Routen, fehlende Fahrzeuge und unbekannte Kapazitäten sind ausgeschlossen.","Учитывается время работы линии. Линии с разрывами, без автобусов или без данных о вместимости исключаются.","서비스 시간 계산. 부서진 경로, 누락 된 차량 및 알 수없는 용량은 제외됩니다.","サービスの時間のカウント。壊れたルート、欠落した車および未知の容量は除外されます。","Conta o tempo em operação. Linhas interrompidas, sem ônibus ou sem capacidade conhecida ficam fora do cálculo."],
    opsOccHint: ["车辆载客率是车上人数占车辆总容量的比例。高峰拥挤或经常排队的线路不列入低客流处理。","車輛載客率是車上人數占車輛總容量的比例。尖峰壅擠或經常排隊的路線不列入低客流處理。","Vehicle occupancy is the share of passenger capacity in use. Lines with crowded peaks or frequent queues are excluded from low-ridership review.","Die Fahrzeugauslastung ist der Anteil der belegten Plätze an der Gesamtkapazität. Linien mit starker Auslastung zu Spitzenzeiten oder häufigen Warteschlangen werden von der Prüfung ausgenommen.","Заполняемость автобуса — это доля его вместимости, занятая пассажирами. Линии с частыми очередями или высокой заполняемостью в часы пик исключаются из проверки.","차량 탑승률은 전체 정원 중 현재 승객이 차지하는 비율입니다. 혼잡 시간대에 승객이 많거나 대기 줄이 자주 생기는 노선은 이용객이 적은 노선의 검토 대상에서 제외합니다.","乗車率は、車両の定員に対する乗客数の割合です。ピーク時に混雑したり、停留所でたびたび行列ができたりする路線は、利用の少ない路線の見直し対象から外れます。","A ocupação é a proporção da capacidade total usada pelos passageiros. Linhas com picos de lotação ou filas frequentes ficam fora da análise de baixa demanda."],
    opsTune: ["调整评估时间和载客率","調整評估時間與載客率","Adjust periods and occupancy","Anpassungszeiten und Belegung","Скорректировать периоды и заполняемость","검토 기간과 차량 탑승률 조정","確認期間と乗車率を調整","Ajuste os períodos e ocupação."],
    opsSaveReview: ["保存评估条件","儲存評估條件","Save criteria","Kriterien speichern","Сохранить критерии","검토 기준 저장","基準を保存","Economize critérios."],
    opsHourBounds: ["评估 6–168 小时；新线保护 0–168 小时；载客率 1–30%。","評估期 6–168 小時、新線保護期 0–168 小時、載客率 1–30%。","Review: 6–168 h. Protection: 0–168 h. Occupancy: 1–30%.","Prüfzeitraum: 6–168 Std. Schutzfrist: 0–168 Std. Auslastung: 1–30 %.","Период оценки: 6–168 ч. Защита: 0–168 ч. Заполняемость: 1–30 %.","검토 기간 6–168시간 · 신규 노선 보호 0–168시간 · 차량 탑승률 1–30%","確認期間 6～168 時間、保護期間 0～168 時間、乗車率 1～30%","Período de análise: 6–168 h. Proteção: 0–168 h. Ocupação: 1–30%."],
    opsFlagged: ["需要关注的线路 · {n} 条","需要關注的路線 · {n} 條","Lines to review · {n}","Linien zur Überprüfung · {n}","Линий для проверки: {n}","검토할 노선 {n}개","要確認の路線 · {n} 本","Linhas para revisar · {n}"],
    opsNone: ["暂时没有符合条件的线路。","暫時沒有符合條件的路線。","No eligible lines yet.","Noch keine förderungswürdigen Linien.","Пока нет подходящих линий.","아직 검토 대상인 노선이 없습니다.","現在、対象となる路線はありません。","Nenhuma linha elegível ainda."],
    opsCheckOne: ["查看 {n} 路","檢視 {n} 路","Review line {n}","Bewertungslinie {n}","Линия {n}","{n}번 노선 검토","路線 {n} を確認","Linha de revisão {n}"],
    opsOccupancy: ["平均载客率 {avg}%，峰值 {peak}%","平均載客率 {avg}%，最高 {peak}%","Average occupancy {avg}% · Peak {peak}%","Mittlere Auslastung {avg} % · Spitze {peak} %","Средняя заполняемость {avg} %, пиковая {peak} %","평균 차량 탑승률 {avg}% · 최고 {peak}%","平均乗車率 {avg}%・最高 {peak}%","Ocupação média {avg}% · Pico {peak}%"],
    opsWaiting: ["有效记录 {now}/{total} 次 · 约每 11 分钟一次","有效記錄 {now}/{total} 次 · 約每 11 分鐘一次","Valid readings {now}/{total} · About every 11 game minutes","Gültige Lesungen {now}/{total} · Über alle 11 Spielminuten","Действительные показания {now}/{total} · Каждые 11 игровых минут","유효한 판독 {now}/{total} · 각 11 게임 분에 관하여","有効な読書 {now}/{total} · 約11のゲーム分","Leituras válidas {now}/{total} · A cada 11 minutos de jogo"],
    opsGuard: ["新线保护中","新線保護中","New line protected","Neue Linie geschützt","Новая линия защищена","신규 노선 보호 중","新規路線を保護中","Nova linha protegida."],
    opsProtected: ["已保留。没有合适的替代线，或本线受保护。","已保留。沒有合適的替代線，或本線受保護。","Retained. No suitable replacement or protected.","Linie bleibt bestehen. Sie ist geschützt oder es gibt keinen geeigneten Ersatz.","Линия сохранена. Она защищена или подходящей замены нет.","노선을 유지합니다. 보호 중이거나 적합한 대체 노선이 없습니다.","路線は維持されます。保護中か、適切な代替路線がありません。","A linha foi mantida. Ela está protegida ou não há substituta adequada."],
    opsAlternative: ["{n} 路按同一方向覆盖本站序，票价不高于本线。","{n} 路以相同順序停靠所有車站，且票價相同或較低。","Line {n} serves these stops in order at the same or lower fare.","Linie {n} bedient diese Haltestellen in derselben Reihenfolge zum gleichen oder einem niedrigeren Fahrpreis.","Линия {n} обслуживает эти остановки в том же порядке по тому же или более низкому тарифу.","{n}번 노선이 같은 순서로 모든 정류장에 정차하며, 운임은 같거나 더 낮습니다.","路線 {n} は、同じ順序ですべての停留所に停車し、運賃は同額以下です。","A linha {n} atende essas paradas na mesma ordem e com tarifa igual ou menor."],
    opsRetire: ["撤销本线","刪除路線","Remove line","Linie einstellen","Закрыть линию","이 노선 폐지","この路線を廃止","Remover a linha"],
    opsRetireConfirm: ["永久删除 {n} 路？公交站会保留。此操作无法撤销。","要永久刪除 {n} 路嗎？公車站會保留。這項操作無法復原。","Permanently remove line {n}? Its bus stops will stay.","Linie {n} endgültig entfernen? Die Haltestellen bleiben bestehen.","Удалить линию {n} без возможности восстановления? Остановки сохранятся.","{n}번 노선을 영구 삭제할까요? 버스 정류장은 그대로 유지됩니다.","路線 {n} を完全に削除しますか？ バス停は残ります。","Excluir a linha {n} permanentemente? Os pontos de ônibus serão mantidos."],
    opsEmpty: ["需等车内和站台均无人才能撤线。","等車上與公車站都沒有這條路線的乘客，再確認刪除。","Wait until buses and stops are empty.","Warten Sie, bis keine Fahrgäste mehr in den Bussen oder an den Haltestellen sind.","Дождитесь, пока в автобусах и на остановках не останется пассажиров.","차 안과 정류장에 승객이 모두 없을 때까지 기다리세요.","車内にも停留所にも乗客がいなくなるまで待ってください。","Aguarde até que não haja passageiros nos ônibus nem nos pontos."],
    opsUseCity: ["按全市设置","按全市設定","Use city rules","Stadtregeln verwenden","Используйте городские правила","시 전체 기준 적용","市全体の設定に従う","Use as regras da cidade."],
    opsStatus: ["本线低客流处理","本線低客流處理","Low ridership on this line","Geringe Nachfrage auf dieser Linie","Низкий спрос на этой линии","이 노선의 낮은 이용률","この路線の利用低迷","Baixa demanda nesta linha"],
    opsOwnTip: ["手动配车优先。已锁定、单独定价、固定配车以及受保护的枢纽专线不会自动撤销。","手動配車優先。已鎖定、單獨定價、固定配車及受保護的接駁專線不會自動停駛。","Manual fleets take priority. Locked lines, custom fares, fixed fleets and hub lines are never automatically withdrawn.","Manuell festgelegte Fahrzeugzahlen haben Vorrang. Gesperrte Linien, Linien mit eigenem Fahrpreis oder fester Fahrzeugzahl und Zubringer zu Verkehrsknoten werden nicht automatisch eingestellt.","Ручное назначение автобусов имеет приоритет. Автоматика не закрывает заблокированные линии, линии с собственным тарифом или фиксированным числом автобусов и линии к пересадочным узлам.","수동 배차가 우선합니다. 잠긴 노선, 개별 운임을 쓰는 노선, 고정 배차 노선, 교통 거점 연결 노선은 자동 폐지되지 않습니다.","手動の配車設定が優先されます。保護中の路線、個別運賃や固定車両数を設定した路線、交通拠点への連絡路線は自動廃止の対象外です。","A frota definida manualmente tem prioridade. Linhas bloqueadas, com tarifa própria ou frota fixa, e linhas de ligação a terminais ficam fora da remoção automática."],
    opsOn: ["开启","開啟","Enable","Ermöglichen","допускать","켜기","有効にする","Activar"],
    opsOff: ["关闭","關閉","Disable","Deaktivieren","инвалид","사용 방법","無効にする","Desativar"],
    opFuture: ["已保存新线路票价。","已儲存新路線票價。","New line fare saved.","Ein neues Line-Tarif gespeichert.","Сэкономлен новый тариф.","새 노선에 적용할 운임을 저장했습니다.","新線運賃保存","Nova linha de tarifa salva."],
    opFares: ["已提交改价，请查看游戏确认结果。","已提交改價，請檢視遊戲確認結果。","Fare changes submitted. Check confirmation below.","Fahrpreisänderungen übermittelt. Die Bestätigung steht unten.","Изменения тарифов отправлены. Состояние подтверждения указано ниже.","운임 변경을 요청했습니다. 아래에서 적용 여부를 확인하세요.","運賃の変更を送信しました。下で反映状況を確認してください。","Alterações de tarifa enviadas. Confira a confirmação abaixo."],
    opSaved: ["已保存","已儲存","Saved","Gespeichert","Спасенный","저장됨","保存済み","Salvo."],
    opChecking: ["正在复核替代线路","正在複核替代路線","Checking replacement","Ersatzüberprüfung","Проверка замены","대체 노선 확인 중","代替路線を確認中","Verificando substituição."],
    opInvalid: ["未应用。请核对范围，或先结束试运行和待确认的改价。","設定未套用。請確認可填的範圍，或先完成試營運及尚未確認的改價。","Not applied. Check the range or finish pending trials and price changes.","Nicht übernommen. Prüfen Sie die zulässigen Werte oder schließen Sie offene Tests und Fahrpreisänderungen ab.","Изменение не применено. Проверьте допустимые значения или завершите испытания и незавершённые изменения тарифа.","적용하지 못했습니다. 입력 범위를 확인하거나 진행 중인 시험 운행과 운임 변경을 마치세요.","設定を適用できませんでした。入力範囲を確認するか、進行中の試験や運賃変更を完了してください。","A alteração não foi aplicada. Verifique os limites ou conclua os testes e ajustes de tarifa pendentes."],
    opBusy: ["正在规划或试运行，请完成后再操作。","請完成目前的規劃或試營運後再繼續。","Finish planning or the trial before continuing.","Schließen Sie zuerst die Planung oder den Testbetrieb ab.","Сначала завершите планирование или пробную эксплуатацию.","먼저 계획 계산이나 시험 운행을 마치세요.","先に計画または試験運行を終えてください。","Termine o planejamento ou o teste antes de continuar."],
    opChanged: ["线路状态已变化，请重新确认。","路線狀態已變化，請重新確認。","Lines changed. Review and confirm again.","Linien geändert. Überprüfen und bestätigen Sie erneut.","Линии изменились. Проверь и подтверди снова.","노선이 변경되었습니다. 목록을 다시 확인하고 확정하세요.","ライン変更。見直し、再度確認します。","As linhas mudaram, revisem e confirmem novamente."],
    opRemoved: ["重复线路已删除，公交站保留。","重複路線已刪除，公車站保留。","Duplicate line removed. Stops retained.","Doppelte Linie eingestellt. Haltestellen bleiben bestehen.","Дублирующая линия снята. Остановки сохранены.","중복 노선을 폐지했습니다. 정류장은 유지됩니다.","重複する路線を廃止しました。停留所は残ります。","Linha duplicada removida. Os pontos foram mantidos."],
    opUnsafe: ["线路仍有人乘坐、候车或缺少可靠替代，已保留。","路線仍有人乘坐、候車或缺少可靠替代，已保留。","Line retained. Riders, queues or no reliable alternative.","Linie bleibt bestehen. Es gibt Fahrgäste, Wartende oder keinen verlässlichen Ersatz.","Линия сохранена. Есть пассажиры, очереди или нет надёжной замены.","노선을 유지합니다. 승객이나 대기 인원이 있거나 확실한 대체 노선이 없습니다.","路線を維持します。乗客や待ち客がいるか、確実な代替がありません。","Linha mantida. Ainda há passageiros ou filas, ou não há alternativa confiável."],
    opsCriteria: ["评估 {h} 小时，新线保护 {p} 小时，平均载客率低于 {v}%。","評估 {h} 小時，新線保護 {p} 小時，平均載客率低於 {v}%。","Review {h} h · Protect {p} h · Below {v}% occupancy","Bewertung {h} h · Schützen Sie {p} h · Unten {v}% Belegung","Обзор {h} h · Защита {p} h · Ниже {v}% заполняемости","검토 {h} h · 보호 {p} h · 아래 {v}% 보장","レビュー {h} h · 保護 {p} h · 下 {v}% 占める","Revisão {h} h · Proteja {p} h · Abaixo {v}% de ocupação"],
    opsOnlyReview: ["要允许自动撤线，还需在全市低客流设置中单独开启。","要允許自動撤線，還需在全市低客流設定中單獨開啟。","Automatic withdrawal also requires city permission.","Die automatische Buslinie Entfernung erfordert auch die Stadtberechtigung.","Автоматическое удаление автобусной линии также требует разрешения города.","자동으로 노선을 폐지하려면 시 전체 설정에서 자동 폐지를 허용해야 합니다.","路線を自動で廃止するには、市全体の設定でも自動廃止を許可してください。","Remoção automática da linha de ônibus também requer permissão da cidade."],
    opsDeficit: ["运力不足","運力不足","Fleet shortage","Zu wenige Busse","Нехватка автобусов","버스 부족","車両不足","Falta de ônibus"],
    opsFull: ["计划可满足","計劃可滿足","Within capacity","Busse reichen aus","Автобусов достаточно","차량 수 충분","必要台数を確保","Frota suficiente"],
    opsDefault: ["当前全市票价 {p}","當前全市票價 {p}","Current city fare {p}","Aktueller Stadttarif {p}","Текущий городской тариф {p}","현재 시 공통 운임 {p}","現在の都市運賃 {p}","Passagem atual da cidade {p}"],
    opsSelected: ["现有线路","現有路線","Existing lines","Vorhandene Linien","Существующие линии","기존 노선","既存路線","Linhas existentes."],
    opsScope: ["适用范围","適用範圍","Apply to","Anwendungsbereich","Применить к","적용 범위","適用範囲","Aplicar a"],
    opsReviewName: ["按需求自动调车","按需求自動調車","Adaptive dispatch","Bedarfsgerechte Fahrzeugzuteilung","Распределение по спросу","수요 기반 배차","需要に応じた配車","Ajuste de frota conforme a demanda"],
    opsLowTitle: ["载客率低","載客率低","Low occupancy","Geringe Fahrzeugauslastung","Низкая заполняемость","낮은 차량 탑승률","乗車率が低い","Baixa ocupação"],
    opsMore: ["需要增建线路或调整站序，可在“自动化开关”中分别开启。","需要增建路線或調整站序，可在“自動化開關”中分別開啟。","Enable suggestions and route improvements separately in Automation.","Ermöglichen Sie Anregungen und Routenverbesserungen separat in der Automation.","Включите предложения и усовершенствования маршрута отдельно в автоматизации.","자동화에서 별도의 제안 및 경로 개선이 가능합니다.","新路線の提案と路線の改善は、自動化画面で別々に有効にできます。","Ativar sugestões e melhorias de rota separadamente na Automação."],
    nativeOpen: ["在游戏中打开 {n} 路","在遊戲中開啟 {n} 路","Open line {n} in game","Linie {n} im Spiel öffnen","Открыть линию {n} в игре","게임에서 {n}번 노선 열기","ゲーム内で路線 {n} を開く","Abrir a linha de ônibus {n} no jogo"],
    nativeWait: ["正在打开…","正在開啟…","Opening…","Wird geöffnet…","Открывается…","여는 중…","開いています…","Abrindo…"],
    nativeFailed: ["游戏暂未选中这条线，请重新选择。","遊戲暫未選中這條線，請重新選擇。","Select the line again.","Linie erneut auswählen.","Выберите линию ещё раз.","노선을 다시 선택하세요.","路線をもう一度選んでください。","Selecione a linha novamente."],
    toolsMore: ["更多工具","更多工具","More tools","Mehr Werkzeuge","Больше инструментов","더 많은 도구","より多くのツール","Mais ferramentas."],
    toolsHub: ["选择机场、客运港口或火车站作终点","選擇機場、客運港口或火車站作終點","Choose a passenger hub as a terminal","Wählen Sie eine Fahrgastnabe als Terminal","Выберите пассажирский хаб в качестве терминала","여객 허브를 터미널로 선택하십시오.","ターミナルとして乗客ハブを選んで下さい","Escolha um centro de passageiros como terminal"],
    toolsStyle: ["挑选新建车站的外观","挑選新建車站的外觀","Choose the appearance of new stops","Aussehen neuer Haltestellen wählen","Выбрать внешний вид новых остановок","새 정류장 외관 선택","新しい停留所の外観を選ぶ","Escolher a aparência dos novos pontos"],
    toolsClean: ["移除线路或站牌，执行前需确认","移除路線或站牌，執行前需確認","Remove lines or stops after confirmation","Linien oder Haltestellen nach Bestätigung löschen","Удалить линии или остановки после подтверждения","확인 후 노선 또는 정류장 삭제","確認後に路線や停留所を削除","Excluir linhas ou pontos após confirmação"],
    toolsCoverage: ["查看覆盖和未服务的出行","檢視涵蓋與未服務的出行","View coverage and missed trips","Abdeckung und nicht bediente Fahrten ansehen","Посмотреть охват и необслуженные поездки","서비스 범위와 연결되지 않는 통행 보기","カバー範囲と未対応の移動を表示","Ver a cobertura e as viagens não atendidas"],
    lineBusy: ["正在规划，完成后可修改。","規劃完成後可修改。","Editing resumes after planning.","Nach der Planung kann wieder bearbeitet werden.","Редактирование доступно после расчёта.","계획 계산이 끝나면 편집할 수 있습니다.","計画の計算後に編集できます。","A edição volta após o planejamento."],
    lineTrial: ["这条线正在试运行，请先决定去留。","這條線正在試營運，請先決定去留。","Finish this trial before editing service.","Beenden Sie den Testbetrieb dieser Linie, bevor Sie den Betrieb bearbeiten.","Завершите пробную эксплуатацию этой линии перед изменением обслуживания.","운행 설정을 바꾸기 전에 이 노선의 시험 운행을 마치세요.","運行設定を変更する前に、この路線の試験運行を終えてください。","Conclua a operação em teste desta linha antes de editar o serviço."],
    serviceProtection: ["已保护 · 可改票价和固定配车","已保護 · 可手動改票價和固定配車","Protected · manual targets and fares available","Geschützt · Feste Buszahl und Fahrpreis einstellbar","Защищена · Доступны фиксированный парк и тариф","보호된 노선 · 고정 배차와 운임 변경 가능","保護中 · 台数と運賃は手動設定可","Protegida · Frota fixa e tarifa disponíveis"],
    serviceHold: ["请在「线路操作」中解锁或确认改动。","啟用自動調度前，先在「路線操作」解除保護或確認改動。","Unlock or accept edits in Line actions to enable scheduling.","Heben Sie den Schutz auf oder übernehmen Sie die Änderungen in den Linienaktionen, um die Planung zu aktivieren.","Снимите защиту или примите изменения в действиях с линией, чтобы настроить расписание.","배차 계획을 설정하려면 노선 관리에서 보호를 해제하거나 노선 변경을 승인하세요.","運行計画を設定するには、路線の操作で保護を解除するか、変更内容を承認してください。","Remova a proteção ou aceite as alterações nas ações da linha para habilitar a programação."],
    serviceExternal: ["请先在游戏中解除其他配车策略。","請先在遊戲中解除其他配車設定。","Clear the other fleet policy in game first.","Heben Sie zuerst die andere Fahrzeugregel für diese Linie im Spiel auf.","Сначала отключите в игре другое правило, задающее число автобусов на этой линии.","게임에서 이 노선에 적용된 다른 배차 설정을 먼저 해제하세요.","この路線に適用されている別の車両数設定を、先にゲーム側で解除してください。","Desative primeiro, no jogo, a outra regra de frota desta linha."],
    serviceFixed: ["已固定配车，解除后可按时段调车。","已固定配車，解除後可按時段調車。","Clear the fixed target to schedule service.","Löschen Sie das festgelegte Ziel, um den Service zu planen.","Очистите фиксированную цель для планирования обслуживания.","서비스 일정에 고정 대상을 지우십시오.","固定対象をクリアしてサービスをスケジュールします。","Remova a frota fixa para programar a distribuição de ônibus."],
    saveFixed: ["应用配车","套用配車","Apply fleet","Feste Fahrzeugzahl übernehmen","Применить число автобусов","고정 배차 적용","固定車両数を適用","Aplicar frota fixa"],
    lineRange: ["请输入 {min}–{max} 的整数。","請輸入 {min}–{max} 的整數。","Enter a whole number from {min} to {max}.","Geben Sie eine ganze Zahl von {min} bis {max} ein.","Введите целое число от {min} до {max}.","{min}에서 {max}으로 전체 번호를 입력하십시오.","{min} から {max} に全番号を入力してください。","Digite um número inteiro de {min} a {max}."],
    shortRange: ["可设 {min}–{max} 辆","可設 {min}–{max} 輛","Range {min}–{max} buses","Reichweite {min}–{max} Busse","Диапазон {min}-{max} автобусов","설정 범위 {min}~{max}대","設定できる範囲：{min}～{max} 台","Alcance {min}–{max} ônibus"],
    trialWait: ["先完成当前试运行","先完成目前試營運","Finish the current trial first","Zuerst den laufenden Testbetrieb abschließen","Сначала завершите текущее испытание","현재 시험 운행을 먼저 마치세요","先に進行中の試験運行を終える","Conclua primeiro o teste em andamento"],
    blockedAuto: ["已暂停，恢复自动化后可开启。","已暫停，恢復自動化後可開啟。","Resume automation to enable options.","Resume Automation, um Optionen zu aktivieren.","Возобновить автоматизацию, чтобы включить опции.","옵션을 변경하려면 자동 운영을 재개하세요.","オプションを有効にするための自動化を再開します。","Retomar a automação para permitir opções."],
    lineMissing: ["游戏正在计算线路，稍后可调整配车。","遊戲正在計算路線，稍後可調整配車。","Waiting for route calculation.","Warten auf Routenberechnung.","В ожидании расчёта маршрута.","경로 계산을 위해 대기.","経路計算を待ちます。","Esperando o cálculo da rota."],
    dispatchNote: ["固定后暂停本线自动调车。","固定後暫停本線自動調車。","Overrides automatic dispatch.","Hat Vorrang vor der automatischen Fahrzeugzuteilung.","Имеет приоритет над автоматическим распределением автобусов.","이 설정은 자동 배차보다 우선합니다.","自動配車より優先されます。","Tem prioridade sobre o ajuste automático da frota."],
    autoImprove: ["线路自我优化","路線自我最佳化","Line optimization","Linien verbessern","Улучшение линий","노선 개선","路線の改善","Melhorar linhas"],
    autoImproveTitle: ["按实测出行调整停靠站","按實測出行調整停靠站","Adapt stops to trips","Halte an erfasste Fahrten anpassen","Настроить остановки по поездкам","통행에 맞춰 정차 조정","移動に合わせて停車を見直す","Ajustar as paradas às viagens"],
    autoImproveHelp: ["在已有站台中寻找能接到新客流的站。也会尝试跳过过近、绕行且缺少需求的站，保留站台。","在已有站臺中尋找能接到新客流的站。也會嘗試跳過過近、繞行且缺少需求的站，保留站臺。","Try stops with observed connections. Skip redundant detours with no recorded demand. Platforms stay in place.","Testet zusätzliche Halte, wenn erfasste Fahrten dafür sprechen, und lässt unnötige Umwege ohne beobachtete Nachfrage aus. Die Haltestellen bleiben bestehen.","Проверьте добавление остановок по наблюдаемым поездкам. Лишние объезды без зарегистрированного спроса можно пропустить. Сами остановки остаются на месте.","기록된 통행이 연결되는 정류장에 정차하는 방안을 시험합니다. 기록된 수요가 없는 불필요한 우회는 건너뜁니다. 정류장 시설은 그대로 둡니다.","記録された移動に対応する停車を試します。利用が記録されていない不要な迂回は省きます。停留所自体は残ります。","Teste paradas que atendam viagens registradas. Pule desvios desnecessários sem demanda observada. Os pontos de ônibus permanecem no lugar."],
    autoStructure: ["线网结构优化","線網結構最佳化","Network optimization","Liniennetz verbessern","Улучшение сети","노선망 개선","路線網の改善","Melhorar a rede"],
    autoStructureTitle: ["合并重复线，拆分长线","合併重複線，拆分長線","Merge or split lines","Verschmelzungs- oder Spaltlinien","Слияние или разделение линий","노선 합치기 또는 나누기","路線を統合・分割","Mesclar ou dividir linhas"],
    autoStructureHelp: ["同方向重叠至少六成、票价相同才考虑合并。长线持续排队时，尝试分成两条有共同换乘站的环线。","同方向重疊至少六成、票價相同才考慮合併。長線持續排隊時，嘗試分成兩條有共同換乘站的環線。","Merge lines with matching fares and at least 60% shared stops in order. Split crowded long lines at a shared stop.","Linien mit gleichem Fahrpreis und mindestens 60 % gemeinsamen Haltestellen in derselben Reihenfolge zusammenführen. Überlastete lange Linien an einer gemeinsamen Haltestelle teilen.","Объединяет линии с одним тарифом, если не менее 60% остановок совпадают в том же порядке. Длинные перегруженные линии делятся на общей остановке.","운임이 같고 전체 정류장의 60% 이상을 같은 순서로 지나는 노선을 합칩니다. 혼잡한 장거리 노선은 공통 정류장에서 나눕니다.","運賃が同じで、停留所の 60% 以上が同じ順序で重なる路線を統合します。混雑した長い路線は、共通の停留所で分割します。","Une linhas com a mesma tarifa e ao menos 60% das paradas em comum na mesma ordem. Divide linhas longas e lotadas em uma parada em comum."],
    autoRelocate: ["基础设施自我修复","基礎設施自我修復","Stop recovery","Haltestellen wiederherstellen","Восстановление остановок","정류장 복구","停留所の復旧","Restaurar paradas"],
    autoRelocateTitle: ["修复故障站，必要时补建","修復故障站，必要時補建","Replace or build missing stops","Fehlende Haltestellen ersetzen oder neu bauen","Заменить или построить недостающие остановки","누락된 정류장 교체 또는 신설","なくなった停留所を探し直すか新設する","Substituir ou construir pontos que faltam"],
    autoRelocateHelp: ["原站消失或连接持续中断时，优先复用 300 米内可达的站台。没有合适的就自动选址建站。每轮最多试 3 个位置，失败保留原线。","可使用 300 公尺內能步行且能通車的既有站點，也可新設站點。每次修復最多試三個位置，失敗時保留原路線。","Reuse a reachable stop within 300 m or build a new one. Try up to three locations per repair. Keep the old line on failure.","Eine erreichbare Haltestelle im Umkreis von 300 m wiederverwenden oder eine neue bauen. Pro Reparatur bis zu drei Standorte prüfen. Bei einem Fehlschlag bleibt die alte Linie erhalten.","Используется доступная остановка в пределах 300 м или строится новая. За одну попытку проверяется до трёх площадок. Если не получилось, старая линия сохраняется.","300m 안에서 접근 가능한 정류장을 재사용하거나 새로 건설합니다. 복구 한 번에 최대 세 곳을 검토하며, 실패하면 기존 노선을 유지합니다.","300 m 以内の利用可能な停留所を再利用するか、新しい停留所を設置します。1 回の復旧で最大 3 か所を試し、失敗した場合は元の路線を維持します。","Reutilize um ponto acessível em até 300 m ou construa um novo. Teste até três locais por reparo. Se falhar, mantenha a linha antiga."],
    autoJudge: ["运营效果评估和回退","營運效果評估和回退","Evaluate and roll back","Testbetrieb bewerten und bei Bedarf zurücknehmen","Оценка пробных линий и возврат прежней сети","시험 운행 평가 및 복원","試験運行の評価と復元","Avaliar testes e reverter"],
    autoJudgeTitle: ["根据试运行结果自动决定去留","根據試營運結果自動決定去留","Decide after a trial","Testlinien übernehmen oder zurücknehmen","Оставить тестовые линии или восстановить прежние","시험 노선 유지 또는 복원","試験運行の結果を確認","Manter ou reverter linhas em teste"],
    autoJudgeHelp: ["只适用于授权自动决定的试运行。明显改善时保留新线并删除可移除的旧线。明显恶化且原线路仍能运营时，恢复原线路并删除可移除的新线。结果不明确时由你决定。","只適用於已授權自動決定的試營運。明顯改善時保留新線並刪除可移除的舊線。明顯惡化且原路線仍可營運時，恢復原路線並刪除可移除的新線。結果不明確時由你決定。","Applies only to trials with automatic decisions enabled. A clear improvement keeps the new lines and removes eligible original lines. A clear decline restores viable original lines and removes eligible trial lines. If the result is unclear, you decide.","Gilt nur für den Probebetrieb mit erlaubter automatischer Entscheidung. Bei klarer Verbesserung bleiben die neuen Linien, und entfernbare alte Linien werden gelöscht. Bei klarer Verschlechterung werden noch nutzbare alte Linien wiederhergestellt und entfernbare Testlinien gelöscht. Bei unklarem Ergebnis entscheiden Sie.","Действует только при разрешённом автоматическом решении по пробной эксплуатации. При явном улучшении новые линии сохраняются, а подлежащие удалению прежние линии удаляются. При явном ухудшении работающие прежние линии восстанавливаются, а подлежащие удалению пробные линии удаляются. Если результат неясен, решаете вы.","자동 결정을 허용한 시험 운행에만 적용됩니다. 뚜렷하게 개선되면 새 노선을 유지하고 삭제 대상인 기존 노선을 폐지합니다. 뚜렷하게 악화되면 운행 가능한 기존 노선을 복원하고 삭제 대상인 시험 노선을 폐지합니다. 결과가 불확실하면 직접 결정합니다.","自動判定を許可した試験運行だけが対象です。明確に改善した場合は新しい路線を採用し、元の路線のうち削除対象のものを廃止します。明確に悪化した場合は運行可能な元の路線を復元し、削除対象の試験路線を廃止します。判断できない場合は自分で決めます。","Vale apenas para testes com decisão automática autorizada. Se houver melhora clara, as novas linhas são mantidas e as anteriores que puderem ser removidas serão excluídas. Se houver piora clara, as linhas anteriores viáveis voltam e as linhas de teste que puderem ser removidas serão excluídas. Se o resultado for inconclusivo, você decide."],
    evolutionHeading: ["线路试运行","路線試營運","Line trials","Linienversuche","Линейные испытания","노선 시험 운행","路線の試験運行","Testes de linha."],
    evolutionGuide: ["每项可以单独开启。先检查新线，确认可用后才停开涉及的旧线。试运行会创建新线路，编号可能改变。","每項可以單獨開啟。先檢查新線，確認可用後才停開涉及的舊線。試營運會建立新路線，編號可能改變。","Enable each option separately. Only affected lines pause after the proposed routes pass initial checks. New lines may get new numbers.","Jede Option lässt sich einzeln aktivieren. Erst wenn ein Vorschlag die Erstprüfung besteht, werden die betroffenen Linien pausiert. Neue Linien können neue Nummern erhalten.","Каждую возможность можно включить отдельно. Затронутые линии приостанавливаются только после первичной проверки предложения. У новых линий могут измениться номера.","옵션마다 따로 켤 수 있습니다. 제안 노선이 초기 검사를 통과한 뒤 해당 노선만 일시 정지합니다. 새 노선에는 다른 번호가 붙을 수 있습니다.","各項目を個別に有効にできます。提案が初期確認を通過した後で、対象路線だけを一時停止します。新しい路線には別の番号が付くことがあります。","Ative cada opção separadamente. Apenas as linhas afetadas são suspensas depois que a proposta passa pela primeira verificação. Novas linhas podem receber números diferentes."],
    manualGuide: ["手动操作请到“线路管理”，选择模组线路，点击“试改线路”。","手動操作請到“路線管理”，選擇模組路線，點選“試改路線”。","For manual trials, choose a managed line in Service and click Try changes.","Wählen Sie unter „Linien“ eine verwaltete Linie und öffnen Sie „Änderungen testen“.","Выберите управляемую линию в разделе «Линии» и запустите пробные изменения.","노선 화면에서 관리 중인 노선을 선택해 변경을 시험하세요.","「路線」で管理中の路線を選び、変更を試してください。","Abra Linhas, escolha uma linha gerenciada e teste uma alteração."],
    cancelTrialBuild: ["取消检查，保持原线","取消檢查，保持原線","Cancel and keep original service","Abbrechen und originalen Service behalten","Отменить и сохранить прежние линии","취소하고 기존 노선 유지","中止して元の路線を維持","Cancele e mantenha o serviço original"],
    trialCancelled: ["已取消试运行，原线未改动。","已取消試營運，原線未改動。","Trial cancelled. Original service kept.","Testbetrieb abgebrochen. Die bisherigen Linien bleiben erhalten.","Пробная эксплуатация отменена. Прежние линии сохранены.","시험 운행을 취소했습니다. 기존 노선은 유지됩니다.","試験運行を中止しました。元の路線は維持されます。","Teste cancelado. As linhas anteriores foram mantidas."],
    keepTrial: ["保留试运行线路","保留試營運路線","Keep trial service","Testlinien übernehmen","Оставить тестовые линии","시험 노선 유지","試験路線を採用","Manter as linhas em teste"],
    undoTrial: ["恢复原线路","恢復原路線","Restore original service","Bisherige Linien wiederherstellen","Восстановить прежние линии","기존 노선 복원","元の路線に戻す","Restaurar as linhas anteriores"],
    trialReturn: ["打开“自动化与维护”可以保留新线或恢复原线路。","開啟“自動化與維護”可以保留新線或恢復原路線。","Open Automation to keep or undo the trial.","Öffnen Sie „Automatik“, um die Testlinien zu übernehmen oder die bisherigen Linien wiederherzustellen.","Откройте «Автоматика», чтобы оставить тестовые линии или восстановить прежние.","자동화에서 시험 노선을 유지하거나 기존 노선을 복원할 수 있습니다.","「自動化」で試験路線を採用するか、元の路線を復元できます。","Abra Automação para manter as linhas em teste ou restaurar as anteriores."],
    trialJump: ["试改线路","試改路線","Try changes","Änderungen testen","Испытание","노선 변경 시험하기","路線の変更を試す","Testar mudanças"],
    trialIntro: ["先检查方案，再决定是否试运行。手动开始的试运行由你决定保留还是回退。","先檢視方案，再決定是否試營運。手動開始的試營運由你決定保留或復原。","Review the proposal before starting. For a trial you start manually, you decide whether to keep it or restore the original service.","Prüfen Sie den Vorschlag vor dem Start. Bei einem manuell gestarteten Probebetrieb entscheiden Sie, ob die neuen oder die bisherigen Linien bleiben.","Проверьте предложение перед запуском. Если вы запустили пробную эксплуатацию вручную, вы решаете, оставить новые линии или восстановить прежние.","시작하기 전에 제안을 확인하세요. 직접 시작한 시험 운행은 유지할지, 기존 노선을 복원할지 직접 결정합니다.","開始前に提案を確認してください。手動で始めた試験運行は、採用するか元の路線に戻すかを自分で決めます。","Confira a proposta antes de começar. Se você iniciar o teste manualmente, cabe a você decidir se mantém a mudança ou restaura as linhas anteriores."],
    inspect1: ["检查增停或跳站","檢查增停或跳站","Check stops","Haltestellen prüfen","Проверить остановки","정류장 점검","停留所を確認","Verificar paradas"],
    inspect2: ["寻找可合并线路","尋找可合併路線","Find a merge","Eine Zusammenkunft finden","Найти слияние","합칠 노선 찾기","統合できる路線を探す","Encontre uma fusão."],
    inspect3: ["寻找拆分点","尋找拆分點","Find a split","Eine Spaltung finden","Найдите раскол","분리할 지점 찾기","分割できる箇所を探す","Encontre uma divisão."],
    inspect4: ["寻找替代站","尋找替代站","Find a replacement","Finden Sie einen Ersatz","Найдите замену","대체 정류장 찾기","代わりの停留所を探す","Ache um substituto."],
    kind1: ["调整停靠站","調整停靠站","Adjust stops","Halte anpassen","Изменить остановки","정차 조정","停車を調整","Ajustar as paradas"],
    kind2: ["合并线路","合併路線","Merge","Verschmelzung","Объединить линии","노선 합치기","路線を統合","Mesclar"],
    kind3: ["拆分线路","拆分路線","Split","Linie aufteilen","Разделить линию","노선 분리","分割","Dividir linha"],
    kind4: ["替换损坏站点","替換損壞站點","Replace stop","Haltestelle ersetzen","Заменить остановку","정류장 교체","停留所を置き換える","Substituir o ponto"],
    addReason: ["第 {at} 站后增停一站。记录到 {evidence} 次往返候选站附近与沿线的出行。","第 {at} 站後增停一站。記錄到 {evidence} 次往返候選站附近與沿線的出行。","Add a stop after call {at}. Observed {evidence} trips between this area and the route.","Fügen Sie nach dem Anruf {at} eine Haltestelle hinzu. Beobachtete {evidence} Verbindungen zwischen dieser Gegend und der Route.","Добавить остановку после звонка {at}. Наблюдалось {evidence} поездок между этим районом и маршрутом.","{at}번째 정차 뒤에 정류장을 추가합니다. 이 지역과 노선 주변을 오가는 통행이 {evidence}건 기록되었습니다.","{at} 番目の停車の後に停留所を追加します。この地域と路線周辺を行き来する移動が {evidence} 件記録されています。","Adicionar um ponto após a parada {at}. Foram registradas {evidence} viagens entre esta região e a linha."],
    skipReason: ["建议跳过第 {at} 站。附近没有记录到归属该站的出行，且有相邻站可用。","建議跳過第 {at} 站。附近沒有記錄到歸屬該站的出行，且有相鄰站可用。","Skip call {at}. No observed trip endpoints were assigned to it and a nearby stop remains.","Halt {at} auslassen. Dort lagen keine erfassten Start- oder Zielpunkte. Eine nahe Haltestelle bleibt.","Пропустить остановку {at}. К ней не привязаны наблюдаемые отправления или назначения, а поблизости есть другая остановка.","{at}번째 정차를 건너뜁니다. 연결된 출발지나 목적지가 없으며, 가까운 정류장은 유지됩니다.","{at} 番目の停車を省きます。割り当てられた出発地や目的地がなく、近くの停留所は残ります。","Pular a parada {at}. Nenhuma origem ou destino observado foi associado a ela, e há outra parada próxima."],
    mergeReason: ["有 {evidence} 个共同站，保留两条线的全部不同站点。","有 {evidence} 個共同站，保留兩條線的全部不同站點。","{evidence} shared stops. Keep all distinct stops from both lines.","{evidence} gemeinsame Haltestellen. Alle unterschiedlichen Haltestellen beider Linien bleiben erhalten.","{evidence} общие остановки. Сохраняйте все отдельные остановки с обеих линий.","{evidence}는 중지를 공유합니다. 두 줄에서 모든 다른 지점을 유지하십시오.","共通の停留所が {evidence} か所あります。両路線の停留所をすべて残し、重複はまとめます。","{evidence} paradas compartilhadas."],
    splitReason: ["原有 {evidence} 站，两条新线在原第 {at} 站换乘。部分乘客需要换车。","原有 {evidence} 站，兩條新線在原第 {at} 站換乘。部分乘客需要換車。","Share call {at} of the original {evidence} stops. Some riders will need to transfer.","Halt {at} von ursprünglich {evidence} bleibt gemeinsamer Umstieg. Für manche Fahrgäste wird ein Umstieg nötig.","Остановка {at} из прежних {evidence} становится общей для пересадки. Некоторым пассажирам потребуется пересадка.","기존 정류장 {evidence}곳 중 {at}번째를 공통 정류장으로 사용합니다. 일부 승객은 환승해야 합니다.","元の {evidence} か所の停留所のうち、{at} 番目を共通の乗換停留所にします。一部の乗客に乗り継ぎが必要になります。","A parada {at} das {evidence} originais passa a ser compartilhada. Alguns passageiros precisarão fazer baldeação."],
    buildStopReason: ["原第 {at} 站附近需要新建 1 座公交站，距原站约 {evidence} 米。","原第 {at} 站附近需要新建 1 座公車站，距原站約 {evidence} 米。","Build one bus stop about {evidence} m from former call {at}.","Bauen Sie eine Bushaltestelle ca. {evidence} m vom ehemaligen Anruf {at}.","Постройте одну автобусную остановку около {evidence} м от бывшего вызова {at}.","전 전화 {at}에서 약 {evidence}m에 대한 하나의 버스 정류장을 구축하십시오.","旧電話{at}から約{evidence}mの1つのバス停を造ります。","Instalar um ponto de ônibus a cerca de {evidence} m da antiga parada {at}."],
    siteLegend: ["橙圈为原站，绿色为候选站，蓝色为所在道路","橙圈為原站，綠色為候選站，藍色為所在道路","Orange ring · original   Green · candidate   Blue · street","Orange Ring · original Grün · Kandidat Blau · Straße","Оранжевое кольцо · оригинальное зеленое · кандидат синий · улица","주황색 원: 기존 위치 · 초록색: 후보 위치 · 파란색: 도로","オレンジの輪：元の停留所／緑：候補地／青：道路","Anel laranja - verde original - candidato rua azul"],
    siteLocate: ["在城市中查看","在城市中檢視","View in city","In der Stadt zeigen","Показать в городе","도시에서 보기","街で確認","Ver na cidade"],
    siteChoice: ["站址 {siteNumber} / {siteCount}","站址 {siteNumber} / {siteCount}","Site {siteNumber} of {siteCount}","Site {siteNumber} von {siteCount}","Сайт {siteNumber} из {siteCount}","후보 위치 {siteNumber}/{siteCount}","候補地 {siteNumber}/{siteCount}","Site {siteNumber} de {siteCount}"],
    nextRepairSite: ["下一个站址","下一個站址","Next site","Nächste Seite","Следующий сайт","다음 후보 위치","次の候補地","Próximo site."],
    prevRepairSite: ["上一个站址","上一個站址","Previous site","Vorherige Seite","Предыдущий сайт","이전 후보 위치","前の候補地","Local anterior"],
    siteExplain: ["已检查人行通道和前后站的行车方向。确认后才建站，优先沿用前一站的样式。取消或回退时，仅清理本次新建、没有移位且无人使用的站。","已檢查人行通道和前後站的行車方向。確認後才建站，優先沿用前一站的樣式。取消或回退時，僅清理本次新建、沒有移位且無人使用的站。","Pedestrian and driving access checked. Build only on confirmation. Prefer the previous stop’s style. On undo, remove only this trial’s unused, unmoved stop.","Zufahrt für Busse und Fußwege wurden geprüft. Gebaut wird erst nach Bestätigung, möglichst im Stil der bisherigen Haltestelle. Beim Rückgängigmachen wird nur die für diesen Test gebaute, unbenutzte und unveränderte Haltestelle entfernt.","Проверены пеший подход и проезд автобусов. Новая остановка строится после подтверждения, по возможности в прежнем стиле. При отмене удаляется только новая остановка этого испытания, если она не используется и не перемещена.","도보 연결과 버스가 다닐 수 있는 경로를 확인했습니다. 승인한 뒤에만 설치하며 기존 정류장 유형을 우선합니다. 되돌릴 때는 이번 시험에서 새로 설치한 정류장 중 아무도 사용하지 않고 위치도 그대로인 것만 삭제합니다.","徒歩とバスの経路を確認済みです。確定後に設置し、可能なら元の停留所と同じ外観にします。取り消すと、この試験で新設した未使用かつ移動されていない停留所だけを削除します。","O acesso a pé e o trajeto dos ônibus foram verificados. O ponto só será construído após confirmação, de preferência com o estilo anterior. Ao desfazer, apenas o ponto criado neste teste será removido, desde que esteja sem uso e não tenha sido movido."],
    buildAndTry: ["新建 1 座车站并试运行","新建 1 座車站並試營運","Build 1 stop and start trial","1 Haltestelle bauen und Testbetrieb starten","Построить 1 остановку и начать испытание","정류장 1곳을 만들고 시험 운행 시작","停留所を 1 か所設置して試験運行を開始","Construir 1 ponto de ônibus e iniciar o teste"],
    buildingStop: ["等待游戏建成新站，原线路暂时保持不变。","等待遊戲建成新站，原路線暫時保持不變。","Waiting for the game to build the bus stop. The original line stays in place.","Das Spiel baut die Haltestelle. Die ursprüngliche Linie bleibt bestehen.","Игра создаёт автобусную остановку. Исходная линия сохраняется.","게임에서 새 버스 정류장을 설치할 때까지 기다립니다. 기존 노선은 유지됩니다.","ゲームが新しいバス停を設置するまでお待ちください。元の路線はそのままです。","Aguardando o jogo instalar o ponto de ônibus. A linha original é mantida."],
    checkingNewStop: ["新公交站已建成，正在检查公交行车路径和乘客步行接入。","新公車站已建成，正在檢查公車行駛路徑與乘客步行可達性。","The bus stop is built. Checking bus routes and walking access.","Die Bushaltestelle wurde gebaut. Fahrwege und Fußwege werden geprüft.","Автобусная остановка построена. Проверяем проезд автобусов и пеший доступ.","버스 정류장을 설치했습니다. 버스가 다닐 수 있는 경로와 도보 접근을 확인합니다.","バス停を設置しました。バスの走行経路と徒歩でのアクセスを確認しています。","O ponto de ônibus foi instalado. Verificando os trajetos dos ônibus e o acesso a pé."],
    repairBuilt: ["新站已接入，线路开始试运行。","新站已接入，路線開始試營運。","New stop connected. Trial started.","Neue Haltestelle angebunden. Testbetrieb gestartet.","Новая остановка подключена. Началась пробная эксплуатация.","새 정류장을 연결하고 시험 운행을 시작했습니다.","新しい停留所を接続し、試験運行を開始しました。","Novo ponto conectado. A operação em teste começou."],
    nextRepairAttempt: ["该位置未通过检查，正在尝试其他位置。","該位置未透過檢查，正在嘗試其他位置。","Site failed checks. Trying another location.","Site hat die Überprüfungen versagt.","Сайт провалил проверку, пытался найти другое место.","사이트가 실패했습니다. 다른 위치를 시도하십시오.","サイトがチェックを失敗しました。別の場所を試してみてください。","O site falhou em verificar, tentando outro local."],
    noRepairStyle: ["没有可建造的路边公交站样式，已保留原线。","沒有可建造的路邊公車站樣式，已保留原線。","No compatible stop model. Original line kept.","Kein passendes Haltestellenmodell vorhanden. Die bisherige Linie bleibt bestehen.","Не найден подходящий вариант остановки. Прежняя линия сохранена.","사용할 수 있는 정류장 모델이 없습니다. 기존 노선은 유지됩니다.","対応する停留所のモデルがありません。元の路線は維持されます。","Nenhum modelo de ponto compatível foi encontrado. A linha anterior foi mantida."],
    failedRepairSite: ["游戏未能确认站台或通行路径。原线保留，可换个站址再试。","遊戲未能確認站臺或通行路徑。原線保留，可換個站址再試。","The stop or its route could not be confirmed. Original line kept. Try another site.","Die Haltestelle oder der Fahrweg konnte nicht bestätigt werden. Die bisherige Linie bleibt. Versuchen Sie einen anderen Standort.","Не удалось подтвердить остановку или путь к ней. Прежняя линия сохранена. Попробуйте другое место.","정류장 또는 운행 경로를 확인하지 못했습니다. 기존 노선은 유지됩니다. 다른 위치를 사용해 보세요.","停留所または経路を確認できませんでした。元の路線は維持されます。別の候補地を試してください。","Não foi possível confirmar o ponto ou o trajeto. A linha anterior foi mantida. Tente outro local."],
    relocateReason: ["原第 {at} 站改用约 {evidence} 米外的已有站台。","將第 {at} 個停靠站換成約 {evidence} 公尺外的站點。","Replace call {at} with a platform about {evidence} m away.","Ersetzen Sie den Anruf {at} mit einer Plattform ca. {evidence} m entfernt.","Замените вызов {at} с платформой на расстоянии около {evidence} м.","{evidence} m에 대한 플랫폼으로 전화 {at}를 대체하십시오.","{at} 番目の停留所を約 {evidence} m 離れた停留所に変更します。","Substituir a parada {at} por um ponto a cerca de {evidence} m."],
    changePreview: ["涉及 {lines}  ·  新方案 {sizes} 站","涉及 {lines}  ·  新方案 {sizes} 站","Lines {lines}  ·  New stop counts {sizes}","Linien {lines} · Neue Haltestellen zählt {sizes}","Линии {lines} · Новые остановки {sizes}","노선 {lines} · 새 정차 횟수 {sizes}","路線 {lines} · 変更後の停車回数 {sizes}","Linhas {lines} · Novas quantidades de paradas {sizes}"],
    launchChange: ["开始试运行","開始試營運","Start trial","Testbetrieb starten","Начать пробную эксплуатацию","시험 운행 시작","試験運行を開始","Iniciar operação em teste"],
    declineChange: ["放弃建议","放棄建議","Dismiss suggestion","Vorschlag verwerfen","Отклонить предложение","제안 닫기","提案を閉じる","Desconsiderar sugestão."],
    draftBlock: ["请先处理当前规划预览，再检查线路。","請先處理目前的規劃預覽，再檢查路線。","Finish the current planning preview first.","Beenden Sie zuerst die aktuelle Planungsvorschau.","Сначала закончите текущий предварительный просмотр планирования.","현재 계획 미리보기를 먼저 완료하십시오.","現在の計画プレビューを最初に完了します。","Termine o planejamento atual primeiro."],
    notEligible: ["本线受保护、分时运营、手动配车或当前路径异常。请先检查线路状态。","本線受保護、分時營運、手動配車或當前路徑異常。請先檢查路線狀態。","Check line protection, hours, manual overrides and route health.","Prüfen Sie den Linienschutz, die Stunden, manuelle Überfahrten und die Routengesundheit.","Проверьте защиту линии, часы, ручные надстройки и здоровье маршрута.","노선 보호, 운행 시간, 수동 배차 설정, 경로 상태를 확인하세요.","ライン保護、時間、マニュアルオーバーライドとルート健康をチェックします。","Verifique a proteção da linha, horas, sobreposições manuais e saúde da rota."],
    noChange1: ["没有发现有足够出行支持的增停或跳站方案。","沒有發現有足夠出行支援的增停或跳站方案。","Insufficient evidence to change stops.","Zu wenige erfasste Fahrten, um die Haltestellen zu ändern.","Недостаточно данных о поездках для изменения остановок.","정류장을 바꿀 만큼 통행 기록이 충분하지 않습니다.","停車位置を変更するための移動データが不足しています。","Há poucos dados de viagens para alterar as paradas."],
    noChange2: ["没有找到同向重叠足够、站序兼容且票价相同的线路。","沒有找到同向重疊足夠、站序相容且票價相同的路線。","No matching fare and compatible overlapping routes.","Keine passenden Tarif und kompatiblen Überlappungsrouten.","Нет совпадающих тарифов и совместимых перекрывающихся маршрутов.","매칭 요금 및 호환되는 중복 경로 없음.","マッチング運賃と互換性のあるオーバーラップルートはありません。","Nenhuma tarifa e rotas de sobreposição compatíveis."],
    noChange3: ["至少需要 12 站、6 公里，并有合适的共同换乘站。","至少需要 12 站、6 公里，並有合適的共同換乘站。","Requires at least 12 stops, 6 km and a shared interchange.","Mindestens 12 Haltestellen, 6 km und eine gemeinsame Umsteigehaltestelle erforderlich.","Нужно не менее 12 остановок, 6 км и общая пересадочная остановка.","정류장 12개 이상, 길이 6km 이상, 공통 환승 정류장이 필요합니다.","停留所が 12 か所以上、距離が 6 km 以上で、共通の乗換停留所が必要です。","São necessários pelo menos 12 paradas, 6 km e um ponto de baldeação em comum."],
    noChange4: ["未找到能单独修复的故障站，或 300 米内没有同时满足步行和行车条件的站址。","未找到能單獨修復的故障站，或 300 米內沒有同時滿足步行和行車條件的站址。","No eligible fault or walkable, drivable site within 300 m.","Keine geeignete Störung oder im Umkreis von 300 m kein Platz mit Fuß- und Busanbindung gefunden.","Нет подходящего нарушения или в пределах 300 м нет места с пешим доступом и проездом для автобуса.","복구할 장애가 없거나 300m 안에 도보와 차량으로 접근 가능한 위치가 없습니다.","復旧対象の問題がないか、300 m 以内に徒歩とバスの両方でアクセスできる候補地がありません。","Nenhum problema elegível ou local acessível a pé e de ônibus em até 300 m."],
    outdated: ["线路或客流有变化，请重新检查。","路線或客流有變化，請重新檢查。","The line or trips changed. Check again.","Die Linie oder die Fahrten änderten sich.","Линия или поездки изменились.","노선이나 통행 기록이 바뀌었습니다. 다시 확인하세요.","路線または移動の記録が変わりました。もう一度確認してください。","A linha ou as viagens mudaram."],
    checkingNew: ["正在检查新线路的道路和乘客连接，原线仍在运营。","正在檢查新路線的道路和乘客連線，原線仍在營運。","Checking new paths and passenger access. The old service is still running.","Neue Wege und Fahrgastzugang überprüfen. Der alte Service läuft noch.","Проверяем новые пути движения и доступ к остановкам. Прежние линии пока работают.","새로운 경로와 여객 액세스 확인. 오래된 서비스는 여전히 실행됩니다.","新しいパスと旅客アクセスをチェック。 古いサービスは引き続き実行されます。","Verificando novos caminhos e acesso aos passageiros."],
    newFailed: ["新方案未通过检查，原线保持不变。","新方案未透過檢查，原線保持不變。","Proposal failed checks. Original service kept.","Der Vorschlag hat die Prüfung nicht bestanden. Die bisherigen Linien bleiben in Betrieb.","Предложение не прошло проверку. Прежняя сеть остаётся в работе.","제안 노선이 검사에 통과하지 못했습니다. 기존 노선 운행은 유지됩니다.","提案が確認を通過しませんでした。元の路線は運行を続けます。","A proposta não passou nas verificações. As linhas anteriores continuam em operação."],
    trialStarted: ["新线已开始试运行，旧线暂时停运。","新線已開始試營運，舊線暫時停運。","Trial running. Original lines paused.","Testbetrieb läuft. Die bisherigen Linien sind pausiert.","Началась пробная эксплуатация. Прежние линии приостановлены.","시험 운행 중입니다. 기존 노선은 일시 정지했습니다.","試験運行を開始しました。元の路線は休止中です。","A operação em teste começou. As linhas anteriores foram suspensas."],
    beforeTrial: ["调整前","調整前","Before","Vorherige","Прежде чем","이전 다음","前のページへ","Antes."],
    afterTrial: ["试运行","試營運","Trial","Testbetrieb","Пробная эксплуатация","시험 운행","試験運行","Em teste"],
    sampleCount: ["{n} 次记录","{n} 次記錄","{n} checks","{n} Kontrollen","{n} Проверки","{n} 체크인","{n} チェック","{n} cheques"],
    trialMetric: ["候车 {waiting} 人  ·  车上 {aboard} 人  ·  车辆 {vehicles} 辆  ·  等待 {wait} 分钟","候車 {waiting} 人  ·  車上 {aboard} 人  ·  車輛 {vehicles} 輛  ·  等待 {wait} 分鐘","Waiting {waiting}  ·  On board {aboard}  ·  Buses {vehicles}  ·  Wait {wait} min","Wartende {waiting} · Im Bus {aboard} · Busse {vehicles} · Wartezeit {wait} Min.","Ожидают {waiting} · В автобусах {aboard} · Автобусов {vehicles} · Ожидание {wait} мин","대기 {waiting}명 · 탑승 {aboard}명 · 버스 {vehicles}대 · 대기 {wait}분","待ち客 {waiting} 人 · 乗車中 {aboard} 人 · バス {vehicles} 台 · 待ち時間 {wait} 分","Esperando {waiting} · A bordo {aboard} · Ônibus {vehicles} · Espera {wait} min"],
    trialRead: ["先预热 2 次，再观察 12 次。人数和车辆为每次检查的平均值，等待时长按候车人数加权。","先預熱 2 次，再觀察 12 次。人數和車輛為每次檢查的平均值，等待時長按候車人數加權。","Two warm-up checks then 12 observations. Counts are averages per check. Wait is weighted by waiting passengers.","Zwei Warm-up-Checks dann 12 Beobachtungen. Zählungen sind Durchschnittswerte pro Check. Warten wird von wartenden Passagieren gewichtet.","Две проверки на разминку, затем 12 наблюдений. Счеты - средние за проверку. Подождите взвешивается ожидающими пассажирами.","준비 점검을 두 번 한 뒤 12번 관찰합니다. 수치는 점검별 평균이며 대기 시간은 대기 승객 수를 반영합니다.","準備確認を 2 回行ってから 12 回観測します。利用者数と車両数は観測ごとの平均です。待ち時間は待ち客数で重み付けします。","O teste tem duas verificações iniciais e, em seguida, 12 medições. Os números de passageiros são médias por medição. O tempo de espera é ponderado pelo número de passageiros na fila."],
    reviewNow: ["立即评估","立即評估","Evaluate now","Jetzt bewerten","Оценить сейчас","지금 투표","今すぐ評価する","Avaliar agora"],
    holdNow: ["改由我决定","改由我決定","Take control","Kontrolle übernehmen","Держать под контролем","직접 결정","制御を取る","Assuma o controle."],
    delegateNow: ["允许自动决定","允許自動決定","Delegate decision","Mod entscheiden lassen","Передать решение моду","자동 결정 허용","自動判定に任せる","Deixar o mod decidir"],
    holdResult: ["已切换为手动决定。","已切換為手動決定。","Manual review selected.","Manuelle Überprüfung ausgewählt.","Выбранный ручной обзор.","선택된 매뉴얼 검토.","選択された手動レビュー。","Revisão manual selecionada."],
    trialProtected: ["试运行线路有变，已停止自动决定。请手动检查。","試營運路線已變更，自動決定已停止。請手動檢查。","The trial lines changed. Automatic decisions are paused. Review the changes yourself.","Die Linien im Probebetrieb haben sich geändert. Automatische Entscheidungen sind ausgesetzt. Prüfen Sie die Änderungen selbst.","Линии пробной эксплуатации изменились. Автоматическое решение приостановлено. Проверьте изменения вручную.","시험 운행 노선이 변경되어 자동 결정이 중지됐습니다. 변경 사항을 직접 확인하세요.","試験路線が変更されたため、自動判定を一時停止しました。変更内容を手動で確認してください。","As linhas em teste mudaram. As decisões automáticas foram suspensas. Verifique as mudanças manualmente."],
    collecting: ["正在收集试运行数据。","正在收集試營運資料。","Collecting observations.","Beobachtungen sammeln.","Сбор наблюдений.","수집 관측.","観察を集める。","Recolhendo observações."],
    checkingFault: ["新线连接异常，正在复查。","新線連線異常，正在複查。","Rechecking new route connections.","Neue Routenverbindungen überprüfen.","Перепроверка новых маршрутных соединений.","새로운 노선 연결 확인.","新しいルートの接続をリセットします。","Verificando novas conexões de rota."],
    suggestKeep: ["建议保留新线","建議保留新線","Recommend keeping new service","Neue Dienstleistungen empfehlen","Рекомендуется сохранить новые линии","새로운 서비스 유지","新規サービスを継続するおすすめ","Recomendo manter um novo serviço."],
    suggestUndo: ["建议恢复旧线","建議恢復舊線","Recommend restoring old service","Renovieren von altem Service","Рекомендуется восстановить прежние линии","기존 노선 복원을 권장합니다.","古いサービスを復元する","Recomendo restaurar o antigo serviço."],
    uncertain: ["变化不明显或原有数据不足，请手动决定。","變化不明顯或原有資料不足，請手動決定。","Inconclusive or incomplete baseline. Decide manually.","Unschlüssige oder unvollständige Basislinie. Entscheiden Sie manuell.","Неубедительный или неполный исходный уровень. Решите вручную.","결과가 불확실하거나 비교 데이터가 부족합니다. 직접 결정하세요.","整形または不完全なベースライン。手動で決定します。","Inconclusivos ou incompletos."],
    unsafeUndo: ["旧线可能仍有损坏，已停止自动回退。","舊線可能仍有損壞，已停止自動回退。","Original service may be damaged. Automatic rollback stopped.","Der bisherige Fahrweg ist möglicherweise unterbrochen. Die automatische Wiederherstellung wurde abgebrochen.","Прежний маршрут может быть нарушен. Автоматическое восстановление остановлено.","기존 노선이 끊겼을 수 있어 자동 복원을 중단했습니다.","元の路線が運行できない可能性があるため、自動復元を中止しました。","O trajeto anterior pode estar interrompido. A restauração automática foi interrompida."],
    keptTrial: ["已保留新线","已保留新線","New service retained","Neuer Service erhalten","Новая услуга сохранена","유지되는 새로운 서비스","新しい路線を採用しました","Novo serviço mantido."],
    undoneTrial: ["已恢复旧线","已恢復舊線","Original service restored","Original Service restauriert","Прежние линии восстановлены","기존 노선을 복원했습니다","オリジナルサービス復元","Serviço original restaurado."],
    trialAuto: ["自动决定 · 关闭面板后才会执行","自動決定 · 關閉面板後才會執行","Delegated · runs after closing the panel","Delegiert · läuft nach dem Schließen des Panels","Делегированный · работает после закрытия панели","자동 결정 허용됨 · 창을 닫으면 실행","委任・パネルを閉じた後に実行","Delegado, corre depois de fechar o painel."],
    trialHuman: ["等待玩家决定","等待玩家決定","Player decides","Spieler entscheidet","Игрок решает","플레이어가 결정","プレイヤーが決定する","O jogador decide."],
    trialLines: ["原线 {a}  →  试运行 {b}","原線 {a}  →  試營運 {b}","Original {a}  →  Trial {b}","Vorher {a} → Test {b}","Прежняя {a} → Тестовая {b}","기존 {a} → 시험 {b}","元の路線 {a} → 試験路線 {b}","Original {a} → Em teste {b}"],
    servicePending: ["修改已提交，等待游戏确认。暂停时请恢复模拟。","修改已提交，等待遊戲確認。暫停時請恢復模擬。","Waiting for game confirmation. Resume the simulation if paused.","Warten auf die Spielbestätigung. Resume die Simulation, wenn gepatelt.","В ожидании подтверждения игры возобновите симуляцию, если остановитесь.","게임 확인을 기다리고 있습니다. 일시 중지하면 시뮬레이션을 재개합니다.","ゲーム確認を待ちます。パユース時にシミュレーションを再開します。","Esperando a confirmação do jogo, retome a simulação se parar."],
    serviceUnconfirmed: ["上次修改未能确认，请核对当前设置。","上次修改未能確認，請核對當前設定。","Last change unconfirmed. Check the current settings.","Letzte Änderung nicht bestätigt. Überprüfen Sie die aktuellen Einstellungen.","Последнее неподтвержденное изменение. Проверьте текущие настройки.","마지막 변경 취소. 현재 설정 확인.","最終変更は未確認です。現在の設定を確認してください。","Última mudança não confirmada, verifique as configurações atuais."],
    fareApplied: ["上次票价修改已生效","上次票價修改已生效","Last fare change confirmed","Letzte Tarifänderung bestätigt","Последнее изменение тарифа подтверждено","마지막 요금 변경","最終運賃変更の確認","Última passagem confirmada."],
    fleetApplied: ["上次配车目标已生效，实际车辆由车库派出","上次配車目標已生效，實際車輛由車庫派出","Last fleet target confirmed. Depots supply the buses","Letztes Flottenziel bestätigt. Depots liefern die Busse","Целевое число автобусов подтверждено. Фактический выпуск зависит от депо.","최근에 지정한 차량 수가 반영되었습니다. 실제 차량은 차고지에서 배차합니다.","最終車両のターゲットが確認されました。デポはバスを供給します","Última meta de frota confirmada. As garagens fornecem os ônibus."],
    fleetReleased: ["已解除手动配车","已解除手動配車","Manual target cleared","Manuelles Ziel gecleart","Ручная цель очищена","수동 배차 목표 해제","マニュアルターゲットクリア","A meta manual foi removida."],
    additionCreated: ["已自动加线，开始观察客流","已自動加線，開始觀察客流","Line added. Monitoring ridership","Linie hinzugefügt. Fahrgastaufkommen wird beobachtet.","Линия добавлена. Собираются данные о пассажиропотоке.","노선을 추가했습니다. 이용객을 모니터링합니다.","路線を追加しました。利用状況を確認中です。","Linha adicionada. Monitorando a demanda."],
    additionUsed: ["已在新增线路上观察到乘客","已在新增路線上觀察到乘客","Passengers observed on the new line","Passagiere, die auf der neuen Linie beobachtet werden","Пассажиров заметили на новой линии","새로운 선에 관찰 된 승객","新線で観察された乗客","Passageiros observados na nova linha"],
    additionEmpty: ["新线 12 次检查均未见乘客，请检查接驳","新線 12 次檢查均未見乘客，請檢查接駁","No riders observed in 12 checks. Review connections","Bei 12 Prüfungen keine Fahrgäste. Anschlüsse prüfen.","За 12 проверок пассажиров не было. Проверьте пересадки и доступ к остановкам.","12번 확인하는 동안 승객이 없었습니다. 연결을 확인하세요.","12 回の確認で利用者がいません。停留所への接続を確認してください。","Nenhum passageiro em 12 verificações. Confira as conexões."],
    additionNoBus: ["新线未见乘客，最近一次检查无车，请检查车库","新線未見乘客，最近一次檢查無車，請檢查車庫","No riders observed and no bus at the last check. Review depots","Zuletzt weder Fahrgäste noch Bus. Depots prüfen.","При последней проверке не было пассажиров и автобусов. Проверьте депо.","마지막 확인에서 승객과 버스가 없었습니다. 차고지를 확인하세요.","前回の確認で利用者もバスもいませんでした。車庫を確認してください。","Sem passageiros ou ônibus na última verificação. Confira as garagens."],
    serviceJump: ["配车与票价","配車與票價","Fleet & fares","Flotte & Tarif","Парк и тариф","차량 및 요금","車両と運賃","Frota e tarifa"],
    manualLine: ["游戏管理","遊戲管理","Game managed","Spiel Managed","Игры управляемые","게임 관리","ゲーム管理","Jogo gerenciado"],
    modLine: ["模组管理","模組管理","Mod managed","Vom Mod verwaltet","Мод управлял","Mod 관리","Mod の管理","Mod gerenciado."],
    serviceBlocked: ["线路受保护。解除保护或确认线路改动后才能编辑。","路線受保護。解除保護或確認路線改動後才能編輯。","Unlock this line or accept its edits to change service.","Heben Sie den Schutz auf oder übernehmen Sie die Änderungen an der Linie, um den Betrieb zu bearbeiten.","Снимите защиту или примите внесённые изменения, чтобы настроить работу линии.","이 노선의 운행을 편집하려면 보호를 해제하거나 노선 변경을 승인하세요.","運行設定を変更するには、路線の保護を解除するか、編集内容を承認してください。","Remova a proteção ou aceite as alterações da linha para editar sua operação."],
    manualHelp: ["你可以改这条线的配车和票价。模组不会自动调车或修复它。","你可以改這條線的配車和票價。模組不會自動調車或修復它。","You can edit buses and fares. Automatic dispatch and repairs are off for this line.","Sie können Fahrzeugzahl und Fahrpreis ändern. Automatische Fahrzeugzuteilung und Reparaturen sind für diese Linie ausgeschaltet.","Можно изменить число автобусов и тариф. Автоматическое распределение автобусов и ремонт этой линии отключены.","이 노선의 차량 수와 운임은 직접 바꿀 수 있습니다. 자동 배차와 자동 복구는 꺼져 있습니다.","車両数と運賃は手動で変更できます。この路線の自動配車と自動修復は無効です。","Você pode alterar a quantidade de ônibus e a tarifa. O ajuste automático de frota e os reparos estão desativados nesta linha."],
    fleetReadout: ["游戏目标 {count} 辆 · 实到 {actual} 辆","遊戲目標 {count} 輛  ·  實到 {actual} 輛","Target {count} buses · {actual} in service","Ziel {count} Busse · {actual} im Dienst","Цель {count} автобусы · {actual} в эксплуатации","대상 {count} 버스 · {actual}","ターゲット {count} バス · {actual} サービス","Meta de {count} ônibus · {actual} em circulação"],
    ticketReadout: ["每次乘车 {charged}","每次乘車 {charged}","Fare per ride {charged}","Fahrpreis pro Fahrt {charged}","Стоимость проезда {charged}","요금 {charged}","あたりの運賃 {charged}","Tarifa por passeio {charged}"],
    waitingPrice: ["已设为 {fare}，等待游戏更新","已設為 {fare}，等待遊戲更新","Set to {fare}, waiting for the game","{fare} angefordert. Das Spiel hat die Änderung noch nicht bestätigt.","Запрошен тариф {fare}. Ожидаем подтверждения от игры.","운임 {fare} 적용을 요청했습니다. 게임의 확인을 기다리는 중입니다.","運賃 {fare} を申請しました。ゲーム側の反映待ちです。","Tarifa {fare} solicitada. Aguardando confirmação do jogo."],
    ticketEdit: ["单程票价","單程票價","Single fare","Einzelpreis","Единый тариф","단일 요금","シングル運賃","Preço da tarifa por viagem"],
    savePrice: ["应用票价","應用票價","Apply fare","Tarif übernehmen","Сохранить тариф","요금 적용","運賃を適用","Aplicar tarifa"],
    rideFree: ["免费","免費","Free","Kostenlos","Бесплатно","무료","フリーダイヤル","Livre"],
    editFree: ["设为免费","設為免費","Make free","Machen Sie sich frei","Сделай свободным","무료로 설정","無料で作って下さい","Libertem-se."],
    priceRange: ["输入 {fareMin}–{fareMax}，或填 0 免费乘车。","輸入 {fareMin}–{fareMax}，或填 0 免費乘車。","Enter {fareMin}–{fareMax} or 0 for free rides.","Einen Wert zwischen {fareMin} und {fareMax} eingeben. 0 bedeutet kostenlose Fahrten.","Введите тариф от {fareMin} до {fareMax} или 0 для бесплатного проезда.","{fareMin}~{fareMax}를 입력하세요. 0이면 무료입니다.","{fareMin}〜{fareMax} を入力してください。無料の場合は 0 です。","Digite um valor de {fareMin} a {fareMax}. Use 0 para viagens gratuitas."],
    unavailablePrice: ["游戏暂未提供票价设置。","遊戲暫未提供票價設定。","Fare controls unavailable.","Tarifkontrollen sind nicht verfügbar.","Контроль тарифов недоступен.","요금제는 불가합니다.","ファア制御は使用できません。","Controles de tarifas indisponível."],
    gameTarget: ["目标车辆数","目標車輛數","Target buses","Zielbusse","Целевые автобусы","대상 버스","ターゲットバス","Meta de ônibus"],
    applyTarget: ["设置配车目标","設定配車目標","Set target bus count","Zielzahl der Busse festlegen","Задать целевое число автобусов","목표 차량 수 설정","目標台数を設定","Definir a meta de ônibus"],
    undoTarget: ["解除手动配车","解除手動配車","Clear override","Klares Override","Сбросить ручное число автобусов","수동 차량 지정 해제","クリアオーバーライド","-Limpe o controle."],
    targetRange: ["可设 {min}–{max} 辆。按当前行程换算发车间隔，改道后目标可能变化。实际派车还取决于车库和路况。","可指定 {min}–{max} 輛車。發車間隔依目前路線的行程換算。改道後目標可能改變，實際配車還取決於車庫和路況。","Choose {min}–{max} buses. This sets the headway for the current journey. Rerouting may change the target. Dispatch depends on depots and roads.","Wählen Sie {min} bis {max} Busse. Dies ändert den Takt für die aktuelle Strecke. Ein neuer Fahrweg kann den Zielwert ändern. Die Zuteilung hängt von Depots und Straßen ab.","Выберите от {min} до {max} автобусов. Это меняет интервал на текущем маршруте. После пересчёта пути цель может измениться. Выпуск зависит от депо и дорог.","버스를 {min}~{max}대 선택하세요. 현재 경로의 운행 간격을 설정합니다. 경로를 다시 계산하면 목표가 바뀔 수 있으며, 실제 배차는 차고지와 도로 상황에 따라 달라집니다.","バスを {min}〜{max} 台指定できます。現在の経路の運行間隔が変わります。経路を引き直すと目標台数も変わる場合があります。実際の配車は車庫と道路の状況によります。","Escolha de {min} a {max} ônibus. Isso ajusta o intervalo do trajeto atual. Mudanças no trajeto podem alterar a meta. O despacho depende das garagens e das vias."],
    takesOver: ["手动配车后，本线自动调车暂停，直到你解除手动配车。","手動配車後，本線自動調車暫停，直到你解除手動配車。","A manual target overrides this line’s automatic dispatch until cleared.","Eine feste Fahrzeugvorgabe hat für diese Linie Vorrang vor der automatischen Zuteilung, bis Sie sie aufheben.","Ручной выбор числа автобусов имеет приоритет над автоматическим распределением на этой линии, пока вы его не отмените.","수동 배차 목표를 해제할 때까지 이 노선의 자동 배차보다 수동 설정이 우선합니다.","固定車両数の設定を解除するまで、この路線の自動配車より手動設定が優先されます。","Uma meta de frota manual tem prioridade sobre o ajuste automático desta linha até ser desativada."],
    unavailableCount: ["等待游戏提供完整路径和可用的配车范围。","等待遊戲提供完整路徑和可用的配車範圍。","Waiting for a complete route and vehicle limits.","Warten auf eine komplette Route und Fahrzeuggrenzen.","В ожидании полного маршрута и лимитов транспортного средства.","완전한 노선과 차량 한계를 기다리기.","完全なルートと車両の制限を待ちます。","Esperando por uma rota completa e limites de veículos."],
    planHeading: ["昼夜配车","晝夜配車","Scheduled service","Geplanter Service","Запланированное обслуживание","주간·야간 배차","スケジュールサービス","Serviço agendado."],
    dayCount: ["白天车辆数","白天車輛數","Day buses","Tagesbusse","Дневные автобусы","당일버스","日帰りバス","Ônibus diurnos"],
    nightCount: ["夜间车辆数","夜間車輛數","Night buses","Nachtbusse","Ночные автобусы","야간버스","夜のバス","Ônibus noturno."],
    savePlan: ["按此数量发车","按此數量發車","Keep these targets","Behalten Sie diese Ziele","Сохраняйте эти цели","이 목표를 지키십시오.","これらのターゲットを保ちましょう","Mantenha esses alvos."],
    saveAdaptive: ["按客流增减","按客流增減","Adapt to demand","Anpassung an die Nachfrage","Адаптация к спросу","수요에 적응","需要への適応","Adaptar-se à demanda"],
    planRange: ["每个时段填 1–{maxPlan} 辆。填相同数字可全天使用同一目标。仅在运营时段生效。","每個時段填 1–{maxPlan} 輛。兩個時段填相同數字即可使用相同目標。僅於營運時段生效。","Enter 1–{maxPlan} buses per period. Use the same number in both periods for a constant target. Applies only during service hours.","Geben Sie pro Zeitraum 1–{maxPlan} Busse ein. Mit derselben Zahl in beiden Zeiträumen bleibt das Ziel gleich. Gilt nur während der Betriebszeit.","Укажите от 1 до {maxPlan} автобусов на каждый период. Одинаковые числа дают постоянную цель. Настройка действует только в часы работы линии.","시간대마다 1~{maxPlan}대를 입력하세요. 두 시간대에 같은 수를 입력하면 목표 대수가 일정해집니다. 운행 시간에만 적용됩니다.","各時間帯に 1～{maxPlan} 台を入力します。両方を同じ台数にすると目標が一定になります。運行時間内だけ有効です。","Informe de 1 a {maxPlan} ônibus em cada período. Use o mesmo número nos dois períodos para manter a meta constante. Vale apenas no horário de operação."],
    planPaused: ["请先在自动化页面恢复调度。","請先在自動化頁面恢復排程。","Resume automation to edit the schedule.","Resume Automation, um den Zeitplan zu bearbeiten.","Возобновить автоматизацию для редактирования графика.","주간·야간 배차를 편집하려면 자동 운영을 재개하세요.","スケジュールを編集するための自動化を再開します。","Retomar a automação para editar o cronograma."],
    planApplied: ["已保存  ·  白天 {day} 辆  /  夜间 {night} 辆","已儲存  ·  白天 {day} 輛  /  夜間 {night} 輛","Saved  ·  Day {day}  /  Night {night}","Gespeichert · Tag {day} / Nacht {night}","День {day} / Ночь {night}","저장 · 일 {day} / 밤 {night}","保存・日 {day}/夜 {night}","Dia salvo {day} / Noite {night}"],
    quietCut: ["当前目标低于基础配车。","目前目標低於基礎配車。","The current fleet target is below the day or night plan.","Die aktuelle Fahrzeugvorgabe liegt unter der Zahl im Tag- oder Nachtplan.","Текущее целевое число автобусов ниже плана на день или ночь.","현재 배차 목표가 주간 또는 야간 계획보다 낮습니다.","現在の目標台数は、昼間または夜間の計画より少なくなっています。","A meta atual de ônibus é menor do que a do plano diurno ou noturno."],
    fleetSharedLower: ["车场运力有限，本线分到的车辆少于需求。","車場運力有限，本線分到的車輛少於需求。","Available depot capacity limits this line's allocation.","Die stadtweite Zuteilung begrenzt diese Linie.","Городское распределение ограничивает число автобусов на этой линии.","차고지의 여유 차량 수에 따라 이 노선에 배정할 수 있는 차량 수가 제한됩니다.","車庫で使える車両数が少ないため、この路線の配車台数が抑えられています。","A distribuição municipal limita a frota desta linha."],
    repairVerified: ["已复查，站间路径和乘客连接已恢复","已複查，站間路徑和乘客連線已恢復","Checked again. Routing and passenger access restored","Wieder überprüft. Routing und Passagierzugang restauriert","Маршрутизация и доступ пассажиров восстановлены","재확인 완료 · 운행 경로와 승객 접근 복구됨","再びチェック。 ルーティングと乗客のアクセスが復元","Roteamento e acesso de passageiros restaurados."],
    repairLimit: ["两次重算后仍有故障，请检查道路和站点","兩次重算後仍有故障，請檢查道路和站點","Still broken after two retries. Check roads and stops","Die Störung besteht nach zwei Versuchen weiter. Prüfen Sie Straßen und Haltestellen.","Проблема осталась после двух попыток. Проверьте дороги и остановки.","두 번 다시 계산했지만 문제가 남았습니다. 도로와 정류장을 확인하세요.","2 回やり直しても問題が解消しませんでした。道路と停留所を確認してください。","O problema continua após duas tentativas. Verifique as vias e os pontos."],
    stopMissing: ["站点缺失或线路不完整，请尝试“寻找替代站”","站點缺失或路線不完整。請嘗試尋找替代站。","Missing stop or incomplete line. Try Find a replacement","Die Linie ist unvollständig oder eine Haltestelle fehlt. Wählen Sie „Ersatz suchen“.","Линия неполная или не хватает остановки. Выберите поиск замены.","정류장이 누락되었거나 노선이 완성되지 않았습니다. 대체 정류장을 찾아보세요.","停留所がないか、路線が未完成です。代わりの停留所を探してください。","Falta um ponto ou a linha está incompleta. Use a opção de buscar um ponto substituto."],
    repairPending: ["已请求重算，等待复查","已請求重算，等待複查","Routing requested. Awaiting verification","Routing beantragt.","Запрошенная маршрутизация. Ожидание проверки","경로 계산을 요청했습니다. 결과를 기다리는 중입니다.","リクエストされたルーティング。 検証を待っています","Roteamento solicitado."],
    compare: ["逐条比较","逐條比較","Compare lines","Vergleichen","Сравнить","비교","比較","Comparar"],
    closeCompare: ["返回方案总览","返回方案總覽","Back to overview","Zur Übersicht","К обзору","요약으로 돌아가기","概要に戻る","Visão geral"],
    compareHead: ["已选 {n} 条 · 预计覆盖 {pct}","已選 {n} 條 · 預計涵蓋 {pct}","{n} chosen · {pct} covered","{n} gewählt · {pct} abgedeckt","{n} выбранный · {pct} покрытый","{n} 선택 · {pct} 덮여","{n} 選択・{pct} カバー","{n} escolhido {pct} coberto"],
    comparing: ["正在计算","正在計算","Calculating","Berechnung","вычисление","계산 중","計算する","Calculando"],
    compareUse: ["预计使用（趟）","預計使用（趟）","Estimated trips","Geschätzte Fahrten","Оценка числа поездок","예상 통행 수","推計移動数","Estimativa de viagens"],
    compareLoss: ["去掉后少服务（趟）","去掉後少服務（趟）","Loss if removed","Verlust, wenn entfernt","Потеря, если удалить","제거하면 손실","取り除かれる場合の損失","Perda se removida"],
    compareText: ["按实测出行比较。换乘可能用到两条线，不能把各行直接相加。未选线路可先选入查看。","按實測出行比較。換乘可能用到兩條線，不能把各行直接相加。未選路線可先選入檢視。","Based on observed trips. Transfers can use two lines. Do not add rows together. Include a route to see its impact.","Grundlage sind erfasste Fahrten. Fahrten mit Umstieg können bei zwei Linien zählen. Addieren Sie die Zeilen daher nicht. Wählen Sie eine Linie aus, um ihre Wirkung zu sehen.","Расчёт основан на наблюдаемых поездках. Поездка с пересадкой может учитываться на двух линиях. Не складывайте значения. Отметьте линию, чтобы увидеть её вклад.","기록한 통행을 기준으로 비교합니다. 환승 통행은 두 노선에 모두 포함될 수 있으므로 행을 합산하지 마세요. 노선을 선택하면 그 영향을 확인할 수 있습니다.","記録した移動に基づいて比較します。乗り継ぎは 2 路線で数える場合があります。行の値は足し合わせず、路線を選んで効果を確認してください。","A comparação usa viagens observadas. Uma viagem com baldeação pode contar em duas linhas, então não some os valores. Selecione uma linha para ver seu efeito."],
    insightHub: ["枢纽接送","樞紐接送","Hub shuttle","Hubbuslinie zu einer Transportnabe","Линия к транспортному узлу","허브 셔틀","ハブシャトル","Linha de ligação"],
    insightStrong: ["有出行依赖","有出行依賴","Adds coverage","Verbessert die Abdeckung","Добавление покрытия","지원하는 통행이 늘어남","カバレッジの追加","Adiciona cobertura."],
    insightAlt: ["可被替代","可被替代","Alternatives","Alternativen","Альтернативы","대안","代替品","Alternativas"],
    insightTest: ["选入后计算","選入後計算","Include to estimate","Auswählen, um die Wirkung zu schätzen","Включая оценку","선택해서 효과 추정","見積もりに含める","Inclua para estimar"],
    insightPending: ["待评估","待評估","Pending","Berechnung ausstehend","В ожидании","계산 대기 중","ペンディング","Pendente."],
    insightEstimate: ["仅有估算","僅有估算","Estimate only","Nur Schätzungen","Оценить только","추정치만 있음","見積りのみ","Estimar apenas."],
    filterAllLabel: ["所有候选","所有候選","All candidates","Alle Kandidaten","Все кандидаты","모든 후보자","すべての候補者","Todos os candidatos."],
    plannerAim: ["乘客愿意走多远？","乘客願意走多遠？","How far should riders walk?","Wie weit sollten die Fahrer gehen?","Как далеко пассажиры могут идти пешком?","얼마나 걸립니까?","ライダーはどれくらい歩くべきでしょうか?","Até onde os passageiros podem caminhar?"],
    planSubtitle: ["选择到站距离和换乘方式。下次计算时按这些条件判断一趟出行能否搭公交。","選擇到站距離和換乘方式。下次計算時按這些條件判斷一趟出行能否搭公車。","These limits determine which journeys count as reachable in the next preview.","Diese Grenzen bestimmen, welche Fahrten in der nächsten Vorschau als erreichbar gezählt werden.","Эти ограничения определяют, какие поездки считаются достижимыми в следующем предварительном просмотре.","다음 미리보기에서 버스로 갈 수 있는 통행을 계산할 때 이 조건을 적용합니다.","ここで指定した距離や条件を、次のプレビューでバスで行ける移動の判定に使います。","Esses limites determinam quais viagens contam como alcançáveis na próxima pré-visualização."],
    walkA: ["走到车站","走到車站","To stop","Zur Haltestelle","До остановки","정류장까지","停留所まで","Até o ponto"],
    walkB: ["换乘步行","換乘步行","Transfer","Beim Umsteigen","При пересадке","환승할 때","乗り継ぎ","Na baldeação"],
    walkC: ["走到目的地","走到目的地","From stop","Zum Ziel","До места назначения","하차 후 목적지까지","降車後に目的地まで","Do ponto ao destino"],
    automaticDistance: ["自动估算","自動估算","Automatic","Automatisieren","автоматический","자동","オートマチック","Automático."],
    automaticEffective: ["自动 · 约 {v} 米","自動 · 約 {v} 公尺","Automatic · approx. {v} m","Automatische · ca. {v} m","Автоматический · приблизительно {v} м","자동 · 약 {v}m","自動・約{v}m","Automático · aprox. {v} m"],
    metersUnit: ["{v} 米","{v} 公尺","{v} m","{v} m","{v} м","{v}m","{v} m","{v} m"],
    directTrip: ["只坐一班车","只坐一班車","Direct only","Nur Direktfahrten","Только прямой","직행만","ダイレクトのみ","Apenas direto."],
    tripQuestion: ["优先照顾哪些出行？","優先照顧哪些出行？","Which trips matter most?","Welche Fahrten sollen Vorrang haben?","Какие поездки важнее для расчёта?","어떤 통행을 우선할까요?","どの移動を優先しますか？","Quais viagens devem ter prioridade?"],
    tuneTrip: ["选择“优先”后，规划会更看重这类出行。“次要”仍会参与计算。","選擇“優先”後，規劃會更看重這類出行。“次要”仍會參與計算。","High priority favors these trips. Low priority still includes them.","Hohe Priorität begünstigt diese Reisen. Niedrige Priorität enthält sie immer noch.","Высокий приоритет благоприятствует этим поездкам. Низкий приоритет по-прежнему включает их.","우선순위가 높을수록 그 통행에 맞는 노선을 우선합니다. 우선순위가 낮아도 통행은 계산에 포함됩니다.","優先度を上げると、その移動に対応する路線が選ばれやすくなります。優先度を下げても計算には含まれます。","Alta prioridade favorece essas viagens, mas a baixa prioridade ainda as inclui."],
    basedOn: ["参考本城的 {n} 趟实测出行","參考本城的 {n} 趟實測出行","Based on {n} recorded trips","Aus {n} erfassten Fahrten","По {n} наблюдаемым поездкам","기록된 통행 {n}건 기준","記録した {n} 件の移動に基づく","Com base em {n} viagens registradas"],
    lowData: ["暂时没有实测出行","暫時沒有實測出行","No recorded trips yet","Noch keine Fahrten erfasst","Пока нет записанных поездок","아직 기록한 통행이 없습니다","移動はまだ記録されていません","Ainda não há viagens registradas"],
    suggestWalk: ["先试适中的步行距离，允许换乘一次。预览后再看哪些地方还缺车。","先試適中的步行距離，允許換乘一次。預覽後再看哪些地方還缺車。","Try moderate walking limits with one transfer, then review the gaps.","Erlauben Sie einen Umstieg und einen mittleren Fußweg. Prüfen Sie anschließend, welche Fahrten weiterhin nicht möglich sind.","Попробуйте средний предел пешего подхода и разрешите одну пересадку. Затем снова проверьте поездки без подходящей линии.","도보 한도를 적당히 설정하고 환승을 한 번 허용한 뒤 서비스 공백을 확인하세요.","徒歩の上限を調整して乗り継ぎを 1 回許可し、カバー範囲の不足を確認してください。","Experimente uma distância de caminhada moderada e permita uma baldeação. Depois, verifique as viagens ainda sem atendimento."],
    suggestTransfer: ["还有 {n} 趟未覆盖。可以先试一次换乘，重新预览后比较。","還有 {n} 趟未涵蓋。可以先試一次換乘，重新預覽後比較。","{n} unserved trips. Try allowing a transfer and compare previews.","{n} Fahrten ohne Verbindung. Testen Sie einen Umstieg und vergleichen Sie die Vorschauen.","Без обслуживания: {n} поездок. Разрешите пересадку и сравните варианты.","연결되지 않는 통행 {n}건. 환승을 허용한 뒤 미리보기를 비교해 보세요.","未対応の移動 {n} 件。乗り継ぎを許可してプレビューを比較してください。","{n} viagens sem atendimento. Permita uma baldeação e compare as prévias."],
    suggestZoom: ["还有 {n} 趟未覆盖。回到地图点“查找缺口”，先看乘客离站有多远。","還有 {n} 趟未涵蓋。回到地圖點“查詢缺口”，先看乘客離站有多遠。","{n} trips are not covered. Use Find gaps to check distances before changing limits.","Für {n} Fahrten gibt es keine passende Busverbindung. Mit „Lücken finden“ können Sie die Entfernungen prüfen, bevor Sie die Grenzwerte ändern.","{n} поездки не покрываются. Используйте Найти промежутки для проверки расстояний до изменения пределов.","연결되지 않는 통행 {n}건이 있습니다. 한도를 바꾸기 전에 서비스 공백 찾기로 거리를 확인하세요.","未対応の移動が {n} 件あります。上限を変える前に、不足箇所を探して距離を確認してください。","{n} viagens estão sem atendimento. Use Buscar lacunas para conferir as distâncias antes de alterar os limites."],
    suggestPending: ["正在核对所选线路。等覆盖结果更新后再比较。","正在核對所選路線。等涵蓋結果更新後再比較。","Wait for the current selection to finish calculating before comparing.","Warten Sie auf die aktuelle Auswahl, um die Berechnung zu beenden, bevor der Vergleich.","Подождите, пока текущий отбор завершит вычисление, прежде чем сравнивать.","계산하기 전에 계산을 완료하는 현재 선택을 기다립니다.","比較する前に計算を完了するために現在の選択を待ってください。","Espere a seleção atual terminar de calcular antes de comparar."],
    suggestNoData: ["可以先按住宅、岗位和学校估算。实测出行积累后再比较新方案。","可以先按住宅、崗位和學校估算。實測出行積累後再比較新方案。","Start from homes, jobs and schools. Compare again after collecting trips.","Starten Sie von Häusern, Jobs und Schulen. Vergleichen Sie nach dem Sammeln von Reisen.","Начните с домов, рабочих мест и школ. Сравните снова после сбора поездок.","주거지, 직장, 학교로 통행을 추정해 시작하세요. 실제 통행을 수집한 뒤 다시 비교하세요.","まず住居・職場・学校から見込まれる移動を使って計画します。移動の記録が集まったら、もう一度比較してください。","Comecem de casas, empregos e escolas, comparem-se depois de colecionar viagens."],
    tryTransfer: ["试用一次换乘","試用一次換乘","Try one transfer","Einen Umstieg zulassen","Попробовать одну пересадку","환승 1회 허용","乗り換えを 1 回許可する","Permitir uma baldeação"],
    planScope: ["只改这座城市。保存会清空旧预览，已经建好的线路不变。","只改這座城市。儲存會清空舊預覽，已經建好的路線不變。","Only this city changes. Saving clears the preview and keeps existing lines.","Änderungen gelten nur für diese Stadt. Beim Speichern wird die Vorschau verworfen. Bestehende Linien bleiben.","Настройки меняются только для этого города. Сохранение сбрасывает предпросмотр. Действующие линии сохраняются.","이 도시의 설정만 바뀝니다. 저장하면 미리보기가 지워지며 기존 노선은 유지됩니다.","設定の適用先はこの街だけです。保存するとプレビューが消えます。既存路線は維持されます。","Só as configurações desta cidade mudam. Salvar limpa a prévia e mantém as linhas existentes."],
    precision: ["精细调整","精細調整","Fine tuning","Feines Tuning","Отличная настройка","좋은 팅","ファインチューニング","Boa afinação."],
    sDemand: ["实测出行和通勤估算","實測出行和通勤估算","Recorded and estimated demand","Aufgenommene und geschätzte Nachfrage","Записанный и оценочный спрос","기록 및 예상된 수요","記録されたおよび推定要求","Demanda observada e estimada"],
    sStops: ["站点与步行距离","站點與步行距離","Stops and walking","Haltestellen und Fußwege","Остановки и пешие переходы","정류장과 도보 거리","停留所と徒歩距離","Pontos e distâncias a pé"],
    sNetwork: ["线路与绕行限制","路線與繞行限制","Network and detours","Netzwerk und Umwege","Сеть и объезды","네트워크 및 우회","ネットワークとデタートル","Rede e desvios"],
    reviewPlan: ["调整后重新预览","調整後重新預覽","Recalculate after saving","Nach dem Sparen neu berechnet","Пересчет после экономии","저장한 뒤 다시 계산","保存後の再計算","Recalcular depois de salvar"],
    dispatchChanged: ["这一时段调整发车间隔 {n} 次","這一時段調整發車間隔 {n} 次","{n} interval changes in this period","{n} Intervalländerungen in diesem Zeitraum","{n} интервальные изменения этого периода","{n} 이 시대의 간격 변화","{n} この期間の間隔の変更","{n} mudanças de intervalo neste período."],
    signFallback: ["公交站牌","公車站牌","Bus stop sign","Bushaltestelle Schild","Знак остановки автобуса","버스 정류장 표시","バス停標識","Ponto de ônibus"],
    roofFallback: ["带顶棚的候车亭","遮蔽式公車站","Bus shelter","Bushaltestelle mit Wartehäuschen","Крытая автобусная остановка","버스 대피소","屋根付きバス停","Abrigo de ônibus"],
    autoMain: ["自动化状态","自動化狀態","Automation status","Automatisierungsstatus","Статус автоматизации","자동화 상태","オートメーションステータス","Estado de automação."],
    autoPause: ["暂停自动化","暫停自動化","Pause automation","Automatik pausieren","Приостановить автоматизацию","자동 운영 일시 정지","自動化を一時停止","Pausar a automação"],
    autoResume: ["恢复自动化","恢復自動化","Resume automation","Automatik fortsetzen","Возобновить автоматизацию","재개","自動運行を再開","Retomar a automação"],
    pauseHelp: ["暂停自动调车、修复和规划。公交继续运营。重新载入城市后会按已保存的设置运行。","暫停自動配車、修復及規劃。公車照常營運。重新載入城市後會套用已儲存的設定。","Pauses automatic dispatch changes, repairs and planning. Buses keep running. Reloading the city restores your saved preferences.","Pausiert die automatische Fahrzeugzuteilung, Reparaturen und Planung. Die Busse fahren weiter. Beim erneuten Laden der Stadt gelten wieder die gespeicherten Einstellungen.","Приостанавливает автоматическое распределение автобусов, ремонт и планирование. Автобусы продолжают ходить. После загрузки города действуют сохранённые настройки.","자동 배차 조정, 복구 및 계획을 일시 정지합니다. 버스 운행은 계속됩니다. 도시를 다시 불러오면 저장된 설정이 적용됩니다.","自動配車の調整、修復、路線計画を一時停止します。バスは運行を続けます。街を読み込み直すと、保存した設定に戻ります。","Pausa os ajustes automáticos de frota, os reparos e o planejamento. Os ônibus continuam circulando. Ao recarregar a cidade, voltam a valer as configurações salvas."],
    autoStopped: ["自动化已暂停，直到手动恢复或重新载入城市。","自動化已暫停，直到手動恢復或重新載入城市。","Automation paused until you resume it or reload the city.","Die Automatik bleibt pausiert, bis Sie sie fortsetzen oder die Stadt neu laden.","Автоматизация приостановлена до возобновления вручную или повторной загрузки города.","직접 재개하거나 도시를 다시 불러올 때까지 자동 운영이 일시 정지됩니다.","再開するか街を読み込み直すまで、自動化は一時停止します。","A automação fica pausada até você retomá-la ou recarregar a cidade."],
    autoSome: ["自动维护已暂停，请检查日志","自動維護已暫停，請檢查日誌","Maintenance error. Check the log","Wartungsfehler. Überprüfen Sie das Protokoll","Ошибка технического обслуживания.","유지 보수 오류. 로그 확인","メンテナンスエラー。ログを確認する","Erro de manutenção."],
    autoLive: ["按当前设置运行","按當前設定執行","Using current settings","Mit aktuellen Einstellungen","Использование текущих настроек","현재 설정 사용","現在の設定を使用する","Usando as configurações atuais"],
    autoOff: ["自动操作已关闭","自動操作已關閉","Automation off","Automatisierung ab","Автоматизация отключена","자동 운영 꺼짐","自動化は無効","Automatização desligada"],
    agoHour: ["{hr} 小时 {min} 分前","{hr} 小時 {min} 分前","{hr}h {min}m ago","Vor {hr}h {min}m","{hr}h {min}h назад","{hr}h {min}m 전","{hr}h {min}m 前に","{hr}h {min}m atrás"],
    leftHour: ["约 {hr} 小时 {min} 分后","約 {hr} 小時 {min} 分後","In ~{hr}h {min}m","In etwa {hr} Std. {min} Min.","Примерно через {hr} ч {min} мин","약 {hr}시간 {min}분 후","約 {hr} 時間 {min} 分後","Em cerca de {hr} h {min} min"],
    clockLast: ["上次检查","上次檢查","Last check","Letzter Check","Последняя проверка","마지막 확인","最終チェック","Última verificação."],
    clockNext: ["下次检查","下次檢查","Next check","Nächster Check","Следующая проверка","다음 수표","次のチェック","Próxima verificação."],
    clockPlan: ["最早重新规划","最早重新規劃","Earliest replan","Früherstes Replan","Самый ранний план","가장 빠른 재계획 시점","早期リプラン","Replano inicial."],
    noScan: ["尚未检查","尚未檢查","Not checked","Nicht überprüft","Не проверено","확인 전","チェックしない","Não verificado."],
    timeOff: ["未启用","未啟用","Off","Aus","Выключено","꺼짐","オフ","Desativado"],
    clockReady: ["条件满足后","條件滿足後","When ready","Wann bereit","Когда будет готов","을 때","準備ができたら","Quando estiver pronto."],
    clockWait: ["暂停中","暫停中","Paused","Pausiert","На паузе","일시 정지","一時停止中","Em pausa"],
    agoMin: ["{n} 分钟前","{n} 分鐘前","{n} min ago","Vor {n} Min.","{n} мин назад","{n}분 전","{n} 分前","Há {n} min"],
    leftMin: ["约 {n} 分钟后","約 {n} 分鐘後","In ~{n} min","In etwa {n} Min.","Примерно через {n} мин","약 {n}분 후","約 {n} 分後","Em cerca de {n} min"],
    justNow: ["刚刚","剛剛","Just now","Jetzt schon.","Только сейчас","방금","たった今","Agora mesmo."],
    autoNote: ["以上为游戏时间。关闭面板、有新出行且没有保留的手动预览时，才会自动规划。","以上為遊戲時間。關閉面板、有新出行且沒有保留的手動預覽時，才會自動規劃。","Game time. Planning needs new trips, a closed panel and no manual preview.","Es gilt die Spielzeit. Für eine Neuplanung sind neue Fahrten erforderlich. Das Fenster muss geschlossen sein und es darf keine manuelle Vorschau offen sein.","Время игровое. Для нового расчёта нужны новые поездки, закрытая панель и отсутствие ручного предпросмотра.","게임 시간을 기준으로 합니다. 새로 기록된 통행이 있고 창이 닫혀 있으며 수동 미리보기가 없을 때만 계획합니다.","時刻はゲーム内のものです。再計画には新しい移動記録が必要で、画面を閉じ、手動プレビューを残していない状態でのみ実行されます。","Usa o tempo do jogo. Para planejar novamente, é preciso ter viagens novas, fechar o painel e encerrar a prévia manual."],
    autoDraft: ["手动预览仍保留，自动规划已暂停。","手動預覽仍保留，自動規劃已暫停。","Manual preview saved. Planning is on hold.","Die manuelle Vorschau wird gespeichert.","Предварительный просмотр сохранен. Планирование приостановлено.","수동 미리보기 저장. 계획은 홀에 있습니다.","マニュアルプレビュー保存。計画は保持されます。","Pré-visualização manual salva."],
    waitNew: ["还在等新出行记录。","還在等新出行記錄。","Waiting for new trips.","Ich warte auf neue Reisen.","В ожидании новых поездок.","새 통행 기록을 기다리는 중입니다.","新しい移動の記録を待っています。","Esperando novas viagens."],
    helpAuto: ["只管理模组线路。单独指定过调车方式的线路优先使用自己的设置。","只管理模組路線。單獨指定過調車方式的路線優先使用自己的設定。","Only managed lines are affected. Individual dispatch settings take priority.","Gilt nur für verwaltete Linien. Einstellungen der einzelnen Linien haben Vorrang.","Действует только на управляемых линиях. Индивидуальные настройки имеют приоритет.","모드가 관리하는 노선에만 적용됩니다. 노선별 배차 설정이 우선합니다.","管理中の路線だけに適用されます。路線ごとの配車設定が優先されます。","Afeta apenas as linhas gerenciadas. As configurações de cada linha têm prioridade."],
    history: ["本次读档的操作记录","本次載入後的操作記錄","Activity since loading","Änderungen seit dem Laden","Действия после загрузки","불러온 뒤 활동 기록","読み込み後の操作履歴","Atividade desde o carregamento"],
    historyNone: ["尚无自动规划或修复记录。这里会保留最近 12 条。","尚無自動規劃或修復記錄。這裡會保留最近 12 條。","No activity yet. The most recent 12 events appear here.","Noch keine Aktivität. Die letzten 12 Ereignisse erscheinen hier.","Последние 12 событий появляются здесь.","아직 기록이 없습니다. 최근 활동 최대 12개를 표시합니다.","記録はまだありません。直近の操作を最大 12 件表示します。","Os últimos 12 eventos aparecem aqui."],
    pausedNow: ["已暂停模组调车和线网维护","已暫停模組調車和線網維護","Paused dispatch and maintenance","Fahrzeugzuteilung und Wartung pausiert","Распределение автобусов и обслуживание приостановлены","배차와 유지보수 일시 정지","配車と保守を一時停止","Distribuição de ônibus e manutenção pausadas"],
    resumedNow: ["已恢复原有自动化设置","已恢復原有自動化設定","Resumed saved automation settings","Resumed gespeicherte Automatisierungseinstellungen","Возобновленные сохраненные настройки автоматизации","저장된 자동화 설정으로 재개","保存された自動化設定を再開","Retomado configurações de automação salvas"],
    repairRequested: ["已请求游戏重算故障线路的路径","已請求遊戲重算故障路線的路徑","Requested routing for a broken line","Forderte Routing für eine gestrichelte Linie","Запрошенная маршрутизация для сломанной линии","끊긴 노선의 운행 경로 재계산을 요청했습니다.","壊れたラインのための要求されたルーティング","Solicitado encaminhamento para uma linha quebrada."],
    suggestReady: ["推荐方案已更新，等待你选择","推薦方案已更新，等待你選擇","Recommendations ready for review","Empfehlungen zur Überprüfung","Рекомендации, готовые к рассмотрению","확인할 노선 제안이 있습니다.","レビューの準備が整いました","Recomendações prontas para revisão."],
    startPlan: ["发现新增出行，开始计算线路","發現新增出行，開始計算路線","New trips found. Planning started","Neue Touren gefunden. Planung begann","Найдены новые поездки. Планирование началось","새 통행 기록을 확인했습니다. 노선 계획을 시작했습니다.","新しい移動の記録を検出し、路線の計画を始めました。","Novas viagens encontradas."],
    partialPlan: ["部分旧线无法评估，本轮只给建议","部分舊線無法評估，本輪只給建議","Existing service incomplete. Suggestions only","Vorhandene Dienstleistung unvollständig. Vorschläge nur","Существующая услуга неполная.","일부 기존 노선을 평가할 수 없어 제안만 제공합니다.","既存のサービス不完全な。提案だけ","Serviço existente incompleto."],
    repeatPlan: ["发现一处缺口，下轮再次核对","發現一處缺口，下輪再次核對","Gap detected. Checking again next cycle","Gap erkannt.","Обнаружен разрыв. Проверка следующего цикла","서비스 공백을 발견했습니다. 다음 점검에 다시 확인합니다.","バスで行けない移動を確認しました。次の確認時に再評価します。","Gap detectado, checando novamente o próximo ciclo."],
    noImprovement: ["没有找到能增加覆盖的线路","沒有找到能增加涵蓋的路線","No line improved coverage","Keine Linie verbesserte Abdeckung","Ни одна из линий не увеличила охват поездок","더 많은 통행을 지원할 노선이 없습니다.","ラインの改善された適用範囲無し","Nenhuma linha melhorou a cobertura."],
    addRequested: ["两次发现同一缺口，已请求追加一条线","兩次發現同一缺口，已請求追加一條線","Gap found twice. Requested one extra line","Dieselbe Lücke zweimal gefunden. Eine zusätzliche Linie wurde angefordert.","Пробел обнаружен дважды. Запрошено добавление одной линии.","같은 서비스 공백이 두 번 확인되어 노선 하나를 추가하도록 요청했습니다.","同じ不足を 2 回確認し、路線を 1 本追加するよう要求しました。","A lacuna foi detectada duas vezes. Foi solicitada uma linha adicional."],
    autoError: ["自动维护遇到错误，已暂停","自動維護遇到錯誤，已暫停","Maintenance paused after an error","Wartung nach einem Fehler","Обслуживание остановилось после ошибки","오류가 발생한 후 유지 보수","エラー後のメンテナンスパユース","A manutenção parou após um erro."],
    permitAuto: ["允许模组做哪些事？","允許模組做哪些事？","What may the mod do?","Was kann der Mod tun?","Что может сделать мод?","mod는 무엇을 할 수 있습니까?","mod がどうなるの?","O que o mod pode fazer?"],
    permitNote: ["开启前会再请你确认。关闭立即生效。","開啟前會再請你確認。關閉立即生效。","Enabling requires confirmation. Turning off takes effect immediately.","Zum Einschalten ist eine Bestätigung nötig. Das Ausschalten wirkt sofort.","Для включения нужно подтверждение. Выключение действует сразу.","켜려면 확인이 필요하며, 끄면 즉시 적용됩니다.","有効にするには確認が必要です。無効化はすぐに反映されます。","A ativação exige confirmação. A desativação é imediata."],
    autoSuggestTitle: ["自动推荐新线路","自動推薦新路線","Suggest new routes","Neue Routen vorschlagen","Предлагаю новые маршруты","새로운 노선을 제안","新しいルートを提案する","Sugerir novas rotas."],
    autoRepairTitle: ["修复持续中断的线路","修復持續中斷的路線","Retry broken routes","Retry kaputte Routen","Повторить сломанные маршруты","끊어진 노선의 경로 다시 계산","壊れたルートを再試行する","Tente novamente rotas quebradas."],
    autoExpandTitle: ["允许自动增建线路","允許自動增建路線","Allow automatic construction","Ermöglichen Sie die automatische Konstruktion","Разрешить автоматическое строительство","자동적인 건축","自動構造を割り当てて下さい","Permita a construção automática."],
    deepDiagnosticsTitle: ["记录乘客寻路日志","記錄乘客路徑計算","Log passenger routing","Fahrgastwege protokollieren","Записывать расчёт путей пассажиров в журнал","승객 경로 계산을 로그에 기록","乗客の経路計算をログに記録","Registrar o cálculo de trajetos dos passageiros"],
    filterAll: ["当前名单","目前清單","In this list","In dieser Liste","В этом списке","현재 목록","一覧","Nesta lista"],
    filterPicked: ["已选","已選","Selected","Ausgewählt","Выбрано","선택됨","選択済み","Selecionadas"],
    filterLeft: ["未选","未選","Not selected","Nicht ausgewählt","Не выбрано","선택 안 됨","未選択","Não selecionadas"],
    filterValue: ["按对出行覆盖的影响排序","依對出行涵蓋的影響排序","Sort by coverage impact","Nach Auswirkung auf die Abdeckung sortieren","Сортировать по влиянию на охват поездок","통행 지원에 미치는 영향순","カバー範囲への影響順","Ordenar pelo impacto na cobertura"],
    sortDefault: ["恢复原排序","恢復原排序","Restore default order","Standardsortierung wiederherstellen","Вернуть исходный порядок","기본 순서로 돌아가기","元の並び順に戻す","Restaurar a ordem padrão"],
    selectionGuide: ["点线路看地图，点右侧按钮决定建不建。","點路線看地圖，點右側按鈕決定建不建。","Pick a row for its map. Use the button to include it.","Linie anklicken, um sie auf der Karte zu sehen. Mit der Schaltfläche in die Auswahl aufnehmen.","Нажмите на линию, чтобы увидеть её на карте. Кнопка рядом включает линию в план.","노선을 누르면 지도에 표시됩니다. 옆의 버튼으로 계획에 포함하세요.","路線をクリックすると地図に表示します。隣のボタンで計画に含めます。","Clique na linha para vê-la no mapa. Use o botão ao lado para incluí-la no plano."],
    selectedYes: ["取消选择","取消選擇","Deselect","Abwählen","Исключить","선택 해제","選択解除","Desmarcar"],
    selectedNo: ["选入方案","選入方案","Include","Auswählen","Выбрать","선택","選択","Selecionar"],
    nextChoice: ["可先试选，再比较取消它会少覆盖多少趟。","可先試選，再比較取消它會少涵蓋多少趟。","Include this line to measure its impact.","Nehmen Sie diese Linie in die Auswahl auf, um ihre Wirkung zu prüfen.","Включите эту линию в план, чтобы оценить её вклад.","이 노선을 선택해 서비스 범위에 미치는 영향을 확인하세요.","この路線を含めて効果を確認してください。","Inclua esta linha para medir seu efeito."],
    rankStrong: ["有出行依赖","有出行依賴","Adds coverage","Verbessert die Abdeckung","Добавление покрытия","지원하는 통행이 늘어남","カバレッジの追加","Adiciona cobertura."],
    rankExtra: ["有其他走法","有其他走法","Alternatives exist","Es gibt Alternativen","Альтернативы существуют","대체품","代替品が存在します","Alternativas existem."],
    rankOverlap: ["与原线相近","與原線相近","Similar service","Ähnliche Dienstleistungen","Похожая линия уже есть","기존 노선과 비슷함","同様のサービス","Serviço similar."],
    tripShare: ["预计服务 {n} 趟 · 去掉后少 {k} 趟","預計服務 {n} 趟 · 去掉後少 {k} 趟","{n} assigned · {k} lost if removed","{n} zugeordnet · {k} verloren, wenn entfernt","{n} присвоено · {k} потеряно при удалении","{n} 할당 된 · {k} 제거하면 손실","{n} が割り当てられた · {k} は取除かれると失いました","{n} atribuído {k} perdido se removido"],
    linePurpose: ["这条线服务谁？","這條線服務誰？","Why consider this line?","Warum diese Linie beachten?","Зачем рассматривать эту линию?","이 노선을 제안한 이유","なぜこのラインを考慮すればよいですか。","Por que considerar esta linha?"],
    kindTrunk: ["连接主要客流方向，沿途设站接送乘客。","連線主要客流方向，沿途設站接送乘客。","Serves major travel flows with stops along the way.","Bedient die wichtigsten Verkehrsströme mit Halten entlang der Strecke.","Обслуживает основные потоки, останавливаясь на пути.","주요 통행 구간을 따라 정차하는 노선입니다.","主な移動経路に沿って停車する路線です。","Atende os principais fluxos com paradas ao longo do trajeto."],
    kindLong: ["连接相距较远的地区，适合跨区出行。","連線相距較遠的地區，適合跨區出行。","Links distant areas for longer trips.","Links entfernte Bereiche für längere Ausflüge.","Связывает отдаленные районы для более длительных поездок.","먼 지역을 잇는 장거리 노선입니다.","離れた地域を結ぶ長距離の路線です。","Links áreas distantes para viagens mais longas."],
    kindShort: ["从附近社区接送乘客到干线换乘。","從附近社區接送乘客到幹線換乘。","Feeds local riders into the main network.","Füttert lokale Passagiere in das Hauptnetz.","Питает местных пассажиров в основную сеть.","주요 네트워크로 지역 승객을 공급합니다.","現地の乗客をメインネットワークに送ります。","Passa passageiros locais para a rede principal."],
    kindFast: ["减少沿途停站，方便较远距离的出行。","減少沿途停站，方便較遠距離的出行。","Fewer stops for longer journeys.","Weniger Halte für längere Fahrten.","Меньше остановок для поездок на большие расстояния.","장거리 통행을 위해 일부 정류장을 건너뜁니다.","長距離の移動用に停車回数を減らします。","Tem menos paradas para viagens longas."],
    kindHub: ["围绕你选的固定终点安排接送。","圍繞你選的固定終點安排接送。","Serves your chosen terminal.","Bedient den gewählten Verkehrsknoten.","Обслуживает выбранный пересадочный узел.","선택한 교통 거점을 연결합니다.","選んだ交通拠点に接続します。","Atende o terminal selecionado."],
    impactAssigned: ["预计使用这条线","預計使用這條線","Estimated trips using this line","Geschätzte Fahrten auf dieser Linie","Оценка числа поездок с этой линией","이 노선을 이용할 것으로 예상되는 통행 수","この路線を使う推計移動数","Estimativa de viagens que usam esta linha"],
    impactDirect: ["直达 {d} 趟 · 换乘 {t} 趟","直達 {d} 趟 · 換乘 {t} 趟","{d} direct · {t} with transfers","{d} direkt · {t} mit Umstieg","Напрямую: {d} · С пересадкой: {t}","직행 {d}건 · 환승 {t}건","直通 {d} 件 · 乗り継ぎ {t} 件","{d} diretas · {t} com baldeação"],
    impactLoss: ["取消后少覆盖","取消後少涵蓋","Lost without this line","Fahrten, die ohne diese Linie nicht erreichbar wären","Поездки, которые потеряются без этой линии","이 노선이 없으면 이용할 수 없는 통행","この路線がないと対応できない移動","Viagens que ficariam sem atendimento"],
    tripUnit: ["{n} 趟","{n} 趟","{n} trips","{n} Verbindungen","{n} Поездки","통행 {n}건","移動 {n} 件","{n} viagens"],
    impactDetails: ["估算说明","估算說明","How to read these estimates","Wie man diese Schätzungen liest","Как читать эти оценки","이 견적을 읽는 방법","これらの見積もりを読む方法","Como ler essas estimativas"],
    impactExplain: ["根据出行记录估算，换乘会计入两条线。有其他走法的出行不计入损失。","根據出行記錄估算，換乘會計入兩條線。有其他走法的出行不計入損失。","Transfers count on both lines. Removal loss accounts for alternatives.","Fahrten mit Umstieg zählen bei beiden Linien. Beim Wegfall wird berücksichtigt, welche Alternativen bleiben.","Поездки с пересадкой учитываются на обеих линиях. Потери при снятии линии рассчитаны с учётом альтернатив.","환승하는 통행은 두 노선에 모두 집계합니다. 노선을 제외할 때는 이용 가능한 대체 경로를 반영합니다.","乗り継ぎは両方の路線に数えます。路線を外した際の減少数は、代替経路を考慮した値です。","Viagens com baldeação contam nas duas linhas. A perda ao retirar uma linha considera as alternativas."],
    fleetGuess: ["计划用车 · 白天 {d} 辆，夜间 {n} 辆","預計配車：白天 {d} 輛、夜間 {n} 輛","Plan · {d} buses by day, {n} at night","Plan · {d} Busse täglich, {n} in der Nacht","План · {d} автобусы днем, {n} ночью","계획 · {d} 버스로 하루, {n} 밤에","プラン・{d} バス/日, {n} 夜","Plano · {d} ônibus de dia, {n} à noite"],
    stopEnds: ["第 1 站至第 {n} 站往返","第 1 站至第 {n} 站往返","Out and back to stop {n}","Aus und zurück zur Haltestelle {n}","Назад и обратно на остановку {n}","{n}를 중지하고 다시","{n}を停止するアウトとバック","Fora e de volta para parar {n}"],
    stopPair: ["{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}"],
    repeatStop: ["终点方向以最远站示意，完整路线见停靠顺序。","終點方向以最遠站示意，完整路線見停靠順序。","The farthest stop indicates direction. See the stop list for the full loop.","Der weiteste Stopp zeigt Richtung an. Siehe die Stopliste für die komplette Schleife.","Самая дальняя остановка указывает направление см. стоп-лист для полного цикла.","가장 먼 정류장은 노선의 방향을 보여 줍니다. 전체 왕복 경로는 정류장 순서에서 확인하세요.","最も遠いストップは方向を示します。フルループの停止リストを参照してください。","A parada mais distante indica direção, veja a lista de paradas para o ciclo completo."],
    nearLabel: ["起点与最远站","起點與最遠站","First and farthest stops","Erste und weiteste Stationen","Первая и самая дальняя остановки","첫 번째 및 가장 먼 정거장","第一・最長の停止","Primeira e mais distante paradas"],
    editGuide: ["选中站点可在地图上定位。修改后先更新预览，再决定是否建线。","選中站點可在地圖上定位。修改後先更新預覽，再決定是否建線。","Pick a stop on the map. Update the preview before building.","Wählen Sie einen Stopp auf der Karte. Aktualisieren Sie die Vorschau vor dem Gebäude.","Выберите остановку на карте. Обновите предварительный просмотр перед строительством.","지도에서 정류장을 선택하세요. 노선을 만들기 전에 미리보기를 갱신하세요.","地図で停留所を選びます。路線を作成する前にプレビューを更新してください。","Escolha uma parada no mapa e atualize a pré-visualização antes de construir."],
    hubPrompt: ["哪些枢纽需要专线？","哪些樞紐需要專線？","Which terminals need a shuttle?","Welche Terminals benötigen eine Busleitung zu einer Transportnabe?","От каких транспортных узлов нужны автобусные линии?","어느 교통 거점에 연결 버스가 필요한가요?","連絡バスを計画する交通拠点を選んでください。","Quais terminais precisam de uma linha de ônibus para um centro de transporte?"],
    stylePrompt: ["新建站点用哪些样式？","新建站點用哪些樣式？","Choose styles for new stops","Wählen Sie Stile für neue Stops","Выберите стили для новых остановок","새 정류장 유형 선택","新しい停留所の外観を選ぶ","Escolher o estilo dos novos pontos"],
    styleScope: ["只用于新建的路边站。选多种会随机使用，现有站点保持原样。","只用於新建的路邊站。選多種會隨機使用，現有站點保持原樣。","Only new roadside stops change. Multiple choices are used at random.","Gilt nur für neu gebaute Bushaltestellen am Straßenrand. Bei mehreren gewählten Stilen entscheidet der Zufall.","Действует только для новых уличных автобусных остановок. Из выбранных вариантов оформление подбирается случайно.","새 도로변 버스 정류장에만 적용합니다. 여러 유형을 선택하면 그중 하나가 무작위로 적용됩니다.","新設する道路沿いのバス停だけに適用されます。複数選んだ場合はその中からランダムに使います。","Vale apenas para os novos pontos de ônibus nas vias. Se você escolher vários estilos, o mod sorteia um deles."],
    styleNone: ["没有找到可选的站台样式。","找不到可用的公車站樣式。","No compatible styles were found.","Keine kompatiblen Haltestellenstile gefunden.","Подходящего оформления для остановок не найдено.","사용할 수 있는 정류장 유형을 찾지 못했습니다.","利用できる停留所の外観が見つかりませんでした。","Nenhum estilo compatível de ponto foi encontrado."],
    hubScope: ["选定一端，另一端和沿途站点按出行需求规划。重新预览后逐条决定是否生成。","選定一端，另一端和沿途站點按出行需求規劃。重新預覽後逐條決定是否生成。","Fix one end. Demand determines the other end and stops. Choose which lines to build after recalculating.","Ein Linienende ist fest. Die Nachfrage bestimmt das andere Ende und die Haltestellen. Nach der Neuberechnung können Sie die gewünschten Linien auswählen.","Одна конечная фиксирована. Спрос определяет вторую конечную и промежуточные остановки. После пересчёта выберите линии для создания.","한쪽 종점을 고정하고 수요에 따라 다른 종점과 중간 정류장을 정합니다. 계산한 뒤 만들 노선을 선택하세요.","片方の終点を固定し、需要に応じて反対側の終点と停留所を決めます。再計算後に作成する路線を選びます。","Um terminal fica fixo. A demanda orienta o outro terminal e as paradas. Recalcule e escolha quais linhas criar."],
    chosenCount: ["已选 {n} / {total}","已選 {n} / {total}","{n} of {total} selected","{n} von {total} ausgewählt","{n} из {total} выбран","{n} 선정 {total}","{n} の {total} 選択","{n} de {total} selecionados."],
    selectedMark: ["已选择","已選擇","Selected","Gewählt","Выбрано","선택됨","選択中","Selecionado"],
    chooseMark: ["选择","選擇","Select","Wählen","Выбрать","선택","選択","Escolher"],
    selectEvery: ["全选","全選","Select all","Wählen Sie alle","Выберите все","모두 보기","全て選択","Selecione todos."],
    selectNone: ["清空选择","清空選擇","Clear","Klar.","Чисто.","선택 해제","クリア","Limpar seleção"],
    dangerHead: ["要移除哪些内容？","要移除哪些內容？","What should be removed?","Was sollte entfernt werden?","Что следует удалить?","제거해야 할 일?","削除されるべきことは何ですか。","O que deve ser removido?"],
    dangerNote: ["建议先另存城市。下面每一项都会先核对影响范围，确认后才执行。","建議先另存城市。下面每一項都會先核對影響範圍，確認後才執行。","Save a copy first. Review the scope before confirming removal.","Legen Sie zuerst eine Kopie des Spielstands an. Prüfen Sie vor dem Löschen, was betroffen ist.","Сначала сохраните копию города. Перед удалением проверьте выбранный объём очистки.","먼저 도시를 다른 파일로 저장하세요. 삭제를 확정하기 전에 범위를 확인하세요.","先に街のセーブを複製し、削除を確定する前に対象範囲を確認してください。","Salve uma cópia da cidade primeiro. Confira o que será excluído antes de confirmar."],
    dangerLines: ["移除模组管理的可删除线路，保留受保护线路。","移除模組管理的可刪除路線，保留受保護路線。","Remove eligible managed routes. Protected routes stay.","Geeignete vom Mod verwaltete Linien entfernen. Geschützte Linien bleiben bestehen.","Удаляются подходящие линии под управлением мода. Защищённые линии сохраняются.","모드가 관리하는 노선 중 삭제할 수 있는 노선만 제거합니다. 보호된 노선은 유지됩니다.","MOD が管理する路線のうち、削除できるものを削除します。保護中の路線は残ります。","Remove as linhas elegíveis gerenciadas pelo mod. As linhas protegidas ficam."],
    dangerMap: ["包括玩家手绘线路和其他交通方式，受保护线路也会被移除。","包括玩家手動建立的路線和其他交通方式，受保護路線也會被移除。","Includes hand-drawn routes, other transit modes and protected lines.","Auch selbst erstellte und geschützte Linien sowie Linien anderer Verkehrsmittel sind betroffen.","Включает линии игрока, защищённые линии и линии других видов транспорта.","플레이어가 만든 노선, 보호된 노선, 다른 교통수단의 노선도 삭제 대상입니다.","プレイヤーが作成した路線、保護中の路線、ほかの交通機関の路線も削除対象です。","Inclui linhas criadas pelo jogador, linhas protegidas e linhas de outros meios de transporte."],
    dangerStops: ["也会删除玩家手动放置的路边公交站。使用这些站的线路会受到影响。","也會刪除玩家手動設置的路邊公車站。使用這些站的路線會受影響。","Also deletes manually placed roadside bus stops. Routes using those stops are affected.","Auch manuell platzierte Bushaltestellen am Straßenrand werden entfernt. Linien, die sie nutzen, sind betroffen.","Удаляются и размещённые вручную уличные автобусные остановки. Это может нарушить работу линий, которые на них останавливаются.","플레이어가 도로변에 직접 설치한 버스 정류장도 삭제합니다. 해당 정류장을 사용하는 노선에 영향이 있습니다.","手動で設置した道路沿いのバス停も削除します。これらを利用している路線に影響が出ます。","Também exclui pontos de ônibus instalados manualmente nas vias. As linhas que usam esses pontos serão afetadas."],
    allCity: ["全城","全城","Citywide","Stadtweit","По всему городу","도시 전체","市街地","Toda a cidade"],
    thisMod: ["仅模组","僅模組","Mod only","Nur vom Mod verwaltete Linien","Только мод","모드만","Mod のみ","Só mod."],
    startGuide: ["先看看公交能服务哪些出行","先看看公車能服務哪些出行","See which journeys buses can serve","Sehen Sie, welche Fahrten Busse dienen können","Узнайте, какие автобусы можно обслуживать","버스가 운행하는 것","どの旅程のバスが役立つかを見る","Veja quais viagens os ônibus podem servir."],
    welcomeA: ["设定步行和换乘条件","設定步行和換乘條件","Choose walking and transfer limits","Wählen Sie Geh- und Transfergrenzen","Выберите ограничения на ходьбу и пересадку","걷기 및 이동 제한을 선택하십시오.","ウォーキングと転送制限を選択します。","Escolha andar e transferir limites."],
    welcomeB: ["计算预览，查看覆盖缺口","計算預覽，檢視涵蓋缺口","Preview the network and check gaps","Vorschau des Netzwerks und Kontrolllücken","Просмотр сети и проверка пробелов","네트워크 및 체크 간격 미리보기","ネットワークをプレビューし、ギャップをチェック","Visualize a rede e verifique as lacunas."],
    welcomeC: ["勾选线路，确认后再生成","勾選路線，確認後再生成","Select lines and confirm construction","Wählen Sie Linien und bestätigen Sie die Konstruktion","Выберите линии и подтвердите строительство","선을 선택하고 건설 확인","ラインを選び、構造を確認して下さい","Selecione linhas e confirme construção."],
    draftHelp: ["改变推荐条数会更新名单。自定义可输入任意正整数。","改變推薦條數會更新名單。自定義可輸入任意正整數。","Changing the limit updates the list. Enter a positive number for a custom limit.","Ändern des Limits aktualisiert die Liste. Geben Sie eine positive Zahl für ein benutzerdefiniertes Limit ein.","Изменение лимита обновляет список. Введите положительное число для пользовательского лимита.","제한 업데이트 목록 변경. 사용자 지정 제한에 대한 긍정적 인 번호를 입력합니다.","リストを更新する制限を変更します。カスタム限界の正の数を入力します。","Mudando o limite atualiza a lista."],
    assetSearch: ["输入名称查找","輸入名稱查詢","Find by name","Nach Name suchen","Найти по имени","이름 찾기","名前から探す","Encontre pelo nome."],
    noAssetMatch: ["没有匹配的名称","沒有匹配的名稱","No matching names","Keine übereinstimmenden Namen","Никаких совпадающих имен","일치하는 이름","一致する名前はありません","Sem nomes iguais."],
    filterList: ["筛选候选线路","篩選候選路線","Filter routes","Routen","Фильтровые маршруты","필터 노선","フィルタールート","Filtrar rotas."],
    draftDistance: ["首站至最远站（第 {n} 站）","首站至最遠站（第 {n} 站）","First stop toward stop {n}","Erster Anschlag zum Anschlag {n}","Первая остановка к остановке {n}","{n}를 향해 첫 번째 정류장","スタート地点 {n}","Primeira parada, {n}."],
    previewMissing: ["还没有预览。先选择规划偏好，再到地图页计算。","還沒有預覽。先選擇規劃偏好，再到地圖頁計算。","Choose preferences, then preview the plan on the map.","Wählen Sie Präferenzen, dann Vorschau auf den Plan auf der Karte.","Выберите предпочтения, затем просмотрите план на карте.","선호도를 선택하면 맵에 계획을 미리 볼 수 있습니다.","設定を選択し、マップのプランをプレビューします。","Escolha preferências, e visualize o plano no mapa."],
    draftCount: ["已选 {count} 条待生成","已選 {count} 條待生成","{count} routes selected","{count} Routen ausgewählt","{count} Избранные маршруты","선택 {count} 노선","{count} 選択したルート","{count} rotas selecionadas"],
    routeLabels: ["线路编号","路線編號","Line numbers","Liniennummern","Номера линий","노선 번호","路線番号","Números das linhas"],
    noHelp: ["没有相关说明。试试“换乘”“保护”或“配车”。","沒有相關說明。試試“換乘”“保護”或“配車”。","No matches. Try transfer, protect or buses.","Keine Spiele. Probieren Sie Transfer, schützen oder Busse.","Никаких спичек. Попробуйте трансфер, защиту или автобусы.","검색 결과가 없습니다. ‘환승’, ‘보호’, ‘버스’로 검색해 보세요.","見つかりませんでした。「乗り換え」「保護」「バス」などで検索してください。","Tente transferir, proteger ou ônibus."],
    goActions: ["调车和线路操作","調車和路線操作","Dispatch and actions","Verwalten","Управление","관리","管理","Gerenciar"],
    jumpBack: ["回到客流概览","回到客流概覽","Back to ridership","Zurück zum Fahrgastaufkommen","К пассажиропотоку","이용 현황으로 돌아가기","利用状況に戻る","Voltar à demanda"],
    confirmRelease: ["确认交还，永久停止跟踪","確認交還，永久停止跟蹤","Hand over permanently","Hand über dauerhaft","Передавайте постоянно","영구적으로 손","プレイヤーに完全に引き渡す","Entregue-se permanentemente."],
    confirmEdits: ["接受改动并继续管理","接受改動並繼續管理","Accept changes and resume","Akzeptieren Sie Änderungen und wiederholen","Принять изменения и возобновить","변경 사항을 승인하고 관리 재개","変更を承認して管理を再開","Aceite mudanças e retome."],
    unique: ["取消后少覆盖 {count} 趟","移除後有 {count} 趟出行無法搭乘公車","{count} trips lost if removed","{count} Ausflüge verloren, wenn entfernt","{count} Поездки, потерянные при удалении","이 노선을 빼면 지원하지 못하는 통행 {count}건","この路線を外すと対応できなくなる移動 {count} 件","{count} viagens perdidas se removidas"],
    nearestStop: ["查看最近的方案站点 · {line} 号线第 {stop} 站 · 直线约 {m} 米","檢視最近的方案站點 · {line} 號線第 {stop} 站 · 直線約 {m} 米","Nearest proposed stop · Line {line}, stop {stop} · {m} m straight line","Nächster vorgeschlagener Halt · Linie {line}, Halt {stop} · {m} m Luftlinie","Ближайшая предлагаемая остановка · Линия {line}, остановка {stop} · {m} м по прямой","가장 가까운 제안 정류장 · {line}번 노선의 {stop}번째 정류장 · 직선 거리 {m}m","最寄りの候補停留所 · 路線 {line} の {stop} 番目 · 直線距離 {m} m","Parada proposta mais próxima · Linha {line}, parada {stop} · {m} m em linha reta"],
    settingStopSpacingMeters: ["基准站距为 {v}。客流密集处可加密，低需求路段可拉开。","基準站距為 {v}。客流密集處可加密，低需求路段可拉開。","Base stop spacing is {v}. Busier streets can have closer stops.","Die Basishaltestelle ist {v}. Busierstraßen können nähere Haltestellen haben.","Базовое расстояние между остановками — {v}. На оживлённых улицах остановки можно разместить ближе.","기본 정류장 간격은 {v}입니다. 수요가 많은 도로에서는 더 촘촘히 배치할 수 있습니다.","停留所の基準間隔は {v} です。需要の多い通りでは間隔を狭くできます。","O espaçamento base entre os pontos é de {v}. Em vias com mais demanda, os pontos podem ficar mais próximos."],
    settingSpacingSpread: ["客流少的地方可以拉开站距。填 0 会让各处站距保持一致。","客流少的地方可以拉開站距。填 0 會讓各處站距保持一致。","Allow wider stop spacing where few people travel. Zero keeps spacing even.","In Gebieten mit wenigen Fahrten einen größeren Haltestellenabstand zulassen. Bei 0 bleibt der Abstand gleichmäßig.","В районах с малым числом поездок допускается большее расстояние между остановками. При 0 оно остаётся равномерным.","통행이 적은 지역에서는 정류장 간격을 더 넓힐 수 있습니다. 0이면 간격을 일정하게 유지합니다.","移動の少ない地域では停留所間隔を広げられます。0 にすると間隔を均等に保ちます。","Permite aumentar o espaçamento entre pontos em locais com poucas viagens. O valor 0 mantém o espaçamento uniforme."],
    settingStopReachMeters: ["上车前和下车后分别按 {v} 的步行上限估算可达性。","上車前和下車後分別按 {v} 的步行上限估算可達性。","Coverage uses a walking limit of {v} at each end of a trip.","Für die Abdeckung zählen Fußwege von bis zu {v} pro Weg zur Einstiegs- und von der Ausstiegshaltestelle.","Охват использует предел ходьбы {v} в каждом конце поездки.","출발지에서 승차 정류장까지, 하차 정류장에서 목적지까지 각각 최대 {v}를 걸을 수 있는 통행만 포함합니다.","出発地から乗車する停留所までと、降車した停留所から目的地まで、それぞれ徒歩 {v} 以内の移動を対象にします。","A cobertura admite, em cada ponta do trajeto, uma caminhada de até {v} entre o ponto de ônibus e a origem ou o destino."],
    settingTransferWalkMeters: ["换乘步行上限为 {v}，同时受上面的到站步行上限限制。","轉乘步行上限為 {v}，同時受到站步行上限限制。","The transfer walking limit is {v}, capped by the walking limit to stops.","Beim Umstieg sind bis zu {v} Fußweg möglich. Die Obergrenze für den Fußweg zur Haltestelle gilt auch beim Umsteigen.","Переносной предел ходьбы составляет {v}, ограниченный лимитом ходьбы для остановок.","환승 도보 한도는 {v}입니다. 정류장까지의 도보 한도도 넘을 수 없습니다.","転送の歩く限界は{v}で、歩く限界によって停止するためにおおわれます。","O limite de transferência é {v}, limitado pelo limite para parar."],
    settingTransferSnapMeters: ["同向站台共用范围为 {v}。填 0 可关闭共用。","同方向而且相距 {v} 以內的站點可共用。填 0 可停用共用。","Same-direction stops can be shared within {v}. Enter 0 to disable sharing.","Haltestellen derselben Fahrtrichtung innerhalb von {v} können gemeinsam genutzt werden. Mit 0 wird die gemeinsame Nutzung deaktiviert.","Остановки одного направления в пределах {v} можно использовать совместно. Значение 0 отключает совмещение.","같은 방향 정류장이 {v} 이내에 있으면 함께 사용할 수 있습니다. 0이면 공유하지 않습니다.","同じ方向で {v} 以内の停留所を共用できます。0 にすると共用しません。","Pontos no mesmo sentido podem ser compartilhados dentro de {v}. Use 0 para desativar."],
    settingMaxRouteOverlap: ["两条线共用的路段，最多占短线的 {pct}%。快线可以与普通干线并行。","兩條線共用的路段，最多佔短線的 {pct}%。快線可以與普通幹線並行。","Shared streets can cover up to {pct}% of the shorter line. Express routes may run alongside local service.","Geteilte Straßen können bis zu {pct}% der kürzeren Linie abdecken. Express-Strecken können entlang des lokalen Dienstes laufen.","Общий участок может составлять до {pct}% длины более короткой линии. Экспрессы могут идти параллельно обычным линиям.","공유 도로 구간은 더 짧은 노선 길이의 {pct}%까지 허용됩니다. 급행은 일반 노선과 나란히 운행할 수 있습니다.","短いほうの路線の長さに対して最大 {pct}% まで道路を共用できます。急行は通常の路線と並行して運行できます。","Ruas compartilhadas podem cobrir até {pct}% da linha mais curta."],
    settingMaxDetourRatio: ["例如开车最短路线是 1 公里，公交最多可绕到约 {distance} 公里。","例如開車最短路線是 1 公里，公車最多可繞到約 {distance} 公里。","For a 1 km drive, allow about {distance} km by bus.","Für eine 1 km Autofahrt, ermöglichen Sie etwa {distance} km mit dem Bus.","Для проезда в 1 км допустите около {distance} км на автобусе.","1km 거리에는 버스로 약 {distance}km가 있습니다.","車で1km、バスで{distance}キロ。","Para uma viagem de 1 km, permitir cerca de {distance} km de ônibus."],
    settingTargetWaitFactor: ["希望平均等车时长不超过游戏默认发车间隔的 {pct}%。实际等候还受路况和派车影响。","希望平均等車時長不超過遊戲預設發車間隔的 {pct}%。實際等候還受路況和派車影響。","Aim to wait no more than {pct}% of the default bus interval. Dispatch and traffic affect actual waits.","Die Wartezeit soll höchstens {pct} % des normalen Bustakts betragen. Sie hängt auch von der Zuteilung und vom Verkehr ab.","Цель — ожидание не дольше {pct}% обычного интервала между автобусами. Реальное время зависит от выпуска машин и дорожного движения.","기본 배차 간격의 {pct}% 이내를 목표 대기 시간으로 설정합니다. 실제 대기 시간은 배차와 교통 상황에 따라 달라집니다.","待ち時間の目標を標準運行間隔の {pct}% 以内に設定します。実際の待ち時間は配車と交通状況によります。","A meta de espera é de até {pct}% do intervalo padrão. O tempo real depende do despacho e do trânsito."],
    settingObservedShare: ["规划时对实测出行的偏重程度。提高后，更看重已经记录到的出行，降低后更看重估算的通勤和上学。","規劃時對實測出行的偏重程度。提高後，更看重已經記錄到的出行，降低後更看重估算的通勤和上學。","Higher values favor recorded trips. Lower values favor estimated work and school travel.","Höhere Werte bevorzugen aufgezeichnete Fahrten. Niedrigere Werte bevorzugen geschätzte Arbeit und Schulreise.","Более высокие значения благоприятствуют зарегистрированным поездкам, более низкие - предполагаемым рабочим и школьным поездкам.","높이면 기록된 통행을, 낮추면 추정한 출퇴근과 통학 통행을 더 반영합니다.","高いほど記録された移動を重視し、低いほど推定した通勤・通学を重視します。","Valores mais altos favorecem viagens gravadas, valores mais baixos favorecem o trabalho estimado e as viagens escolares."],
    settingJobWeight: ["提高后，更优先连接住宅和工作地点。这里只影响估算的通勤。","提高後會優先連接住宅與工作地點，只影響推估的通勤出行。","Raise this to favor estimated trips between homes and jobs.","Erhöhen Sie dies, um geschätzte Reisen zwischen Wohnungen und Jobs zu bevorzugen.","Поднимите это в пользу предполагаемых поездок между домами и рабочими местами.","높이면 주거지와 직장 사이의 추정 통행을 더 중요하게 반영합니다.","高くすると、住居と職場の間で見込まれる移動を重視します。","Levante isso para favorecer viagens estimadas entre lares e empregos."],
    settingSchoolWeight: ["提高后，更优先连接住宅和学校。这里只影响估算的上学出行。","提高後會優先連接住宅與學校，只影響推估的上學出行。","Raise this to favor estimated trips between homes and schools.","Erhöhen Sie dies, um geschätzte Reisen zwischen Häusern und Schulen zu bevorzugen.","Поднимите это в пользу предполагаемых поездок между домами и школами.","높이면 주거지와 학교 사이의 추정 통행을 더 중요하게 반영합니다.","高くすると、住居と学校の間で見込まれる移動を重視します。","Levante isso para favorecer viagens estimadas entre casas e escolas."],
    settingMaxBackboneLines: ["每次搜索先考虑 {v} 条连接主要客流的干线。继续查找可以得到更多候选。","每次搜尋先考慮 {v} 條連線主要客流的幹線。繼續查詢可以得到更多候選。","Consider {v} main lines per search. Search again to find more candidates.","Pro Suche {v} Stammlinien prüfen. Erneut suchen, um weitere Vorschläge zu finden.","Рассматривать {v} магистральных линий за один поиск. Повторите поиск, чтобы найти больше вариантов.","검색 한 번에 간선 {v}개를 검토합니다. 더 많은 후보를 보려면 다시 검색하세요.","1 回の探索で幹線を {v} 本検討します。候補を増やすには再度探索してください。","Considere {v} linhas troncais por busca. Busque novamente para encontrar mais candidatas."],
    settingMaxFeederLines: ["每批最多补充 {v} 条接送附近乘客到干线的支线。设为 0 关闭。","每批最多補充 {v} 條接送附近乘客到幹線的支線。設為 0 關閉。","Add up to {v} feeder routes to trunk stops per batch. Zero disables them.","Je Suchlauf höchstens {v} Zubringerlinien zu den Haltestellen der Stammlinien ergänzen. 0 deaktiviert Zubringer.","Добавлять до {v} подвозящих линий к остановкам магистралей за один поиск. При 0 они отключены.","한 번에 지선을 최대 {v}개 추가해 간선 정류장에 연결합니다. 0이면 지선을 만들지 않습니다.","探索 1 回につき、幹線の停留所につながる支線を最大 {v} 本追加します。0 にすると追加しません。","Adicione até {v} linhas alimentadoras ligadas às paradas troncais por busca. Use 0 para desativar."],
    settingMaxExpressLines: ["每批最多考虑 {v} 条少停站的快线，适合长途客流。设为 0 关闭。","每批最多考慮 {v} 條少停站的快線，適合長途客流。設為 0 關閉。","Consider up to {v} limited-stop lines per batch. Zero disables them.","Pro Suchlauf höchstens {v} Expresslinien mit weniger Halten prüfen. Bei 0 werden keine geprüft.","Рассматривать до {v} экспресс-линий за один поиск. Значение 0 исключает экспрессы.","한 번에 일부 정류장을 건너뛰는 급행을 최대 {v}개 검토합니다. 0이면 급행을 검토하지 않습니다.","検索ごとに、停車する停留所を絞った急行を最大 {v} 本検討します。0 にすると急行は候補に入りません。","Considere até {v} linhas expressas por busca. Use 0 para não considerar expressas."],
    settingMinStopsPerLine: ["往返两侧合起来至少停 {v} 次。提高后，短线更难入选。","往返兩側合起來至少停 {v} 次。提高後，短線更難入選。","At least {v} stops across both directions. Raising it excludes shorter lines.","Mindestens {v} Halte in beiden Richtungen zusammen. Ein höherer Wert schließt kürzere Linien aus.","Не менее {v} остановок в обоих направлениях суммарно. Увеличение значения исключает короткие линии.","왕복을 합쳐 최소 {v}번 정차합니다. 값을 높이면 정차 횟수가 적은 노선은 제외됩니다.","往復合わせて最低 {v} 回停車します。値を上げると停車回数の少ない路線が除外されます。","Pelo menos {v} paradas somando os dois sentidos. Um valor maior exclui as linhas mais curtas."],
    settingMaxStopsPerLine: ["往返合计最多停 {v} 次。提高后，允许同一条线经过更多站。","往返合計最多停 {v} 次。提高後，允許同一條線經過更多站。","Allow at most {v} stops across both directions.","In beiden Richtungen zusammen sind höchstens {v} Halte erlaubt.","Не более {v} остановок суммарно в обоих направлениях.","왕복을 합쳐 한 노선에서 최대 {v}번 정차할 수 있습니다.","停車回数は往復合わせて最大 {v} 回です。","Permite até {v} paradas somando os dois sentidos."],
    settingTimeOfDayFleet: ["开启后分别计算白天和夜间要用多少车。实际调车方式在“自动化”里选。","開啟後分別計算白天和夜間要用多少車。實際調車方式在“自動化”裡選。","Plan bus counts separately for day and night. Choose how to dispatch in Automation.","Fahrzeugzahlen für Tag und Nacht getrennt planen. Die Art der Zuteilung unter „Automatik“ wählen.","Планируйте число автобусов отдельно на день и ночь. Режим распределения выбирается в разделе «Автоматика».","주간과 야간에 사용할 차량 수를 따로 계획합니다. 배차 방식은 자동화에서 선택하세요.","昼間と夜間の車両数を別々に計画します。配車方式は「自動化」で選びます。","Planeje separadamente a quantidade de ônibus de dia e de noite. Escolha o modo em Automação."],
    whySettings: ["改了参数，为什么原来的线没变？","變更設定後，為什麼現有路線沒有變？","Why are existing routes unchanged?","Warum sind bestehende Strecken unverändert?","Почему существующие маршруты не изменились?","왜 기존의 경로가 변경되지 않습니까?","既存のルートが変更されていないのはなぜですか?","Por que as rotas existentes estão inalteradas?"],
    whySettingsBody: ["规划设置只影响下一次计算。保存后重新预览，再决定是否生成。想调整现有线路的发车方式，请打开“线路管理”。","儲存規劃設定，再重新計算預覽即可查看新方案。若要調整現有路線的配車，請開啟「路線管理」。","Save planning settings and recalculate to preview new routes. For dispatch changes on existing lines, open Service.","Speichern Sie die Planungseinstellungen und berechnen Sie eine neue Vorschau. Die Zuteilung bestehender Linien ändern Sie unter „Linien“.","Сохраните настройки и пересчитайте предпросмотр. Распределение автобусов на действующих линиях меняется в разделе «Линии».","계획 설정을 저장하고 다시 계산하면 새 노선을 미리 볼 수 있습니다. 기존 노선의 배차는 노선 화면에서 바꾸세요.","計画設定を保存し、再計算すると新しい路線をプレビューできます。既存路線の配車は「路線」で変更します。","Salve as configurações e recalcule para visualizar as novas linhas. Para ajustar a frota das linhas existentes, abra Linhas."],
    whyMapLabels: ["地图上的数字代表什么？","地圖上的數字代表什麼？","What do map numbers mean?","Was bedeuten Kartennummern?","Что означают номера на карте?","지도 번호는 무엇을 의미합니까?","地図番号はどういう意味ですか?","O que os números do mapa significam?"],
    whyMapLabelsBody: ["彩色数字是候选线路编号，点它只看这条线。单线图上的白色数字是停站顺序。空间不足会隐藏部分编号，放大后可看更多。","彩色數字是候選路線編號，點它只看這條線。單線圖上的白色數字是停站順序。空間不足會隱藏部分編號，放大後可看更多。","Colored numbers identify proposed routes. Pick one to see just that route. White numbers show stop order. Zoom in to reveal more labels.","Farbige Zahlen identifizieren vorgeschlagene Routen. Wählen Sie eine, um nur diese Strecke zu sehen. Weiße Zahlen zeigen Stopp-Ordnung. Zoom in, um mehr Labels zu offenbaren.","Цветные номера обозначают предложенные линии. Выберите номер, чтобы увидеть только эту линию. Белые цифры показывают порядок остановок. При увеличении карты появится больше подписей.","색이 있는 숫자는 노선 후보 번호입니다. 하나를 선택하면 그 노선만 보입니다. 흰 숫자는 정차 순서입니다. 확대하면 번호가 더 많이 표시됩니다.","色付きの番号は路線案を表します。番号を選ぶとその路線だけが表示されます。白い数字は停車順です。拡大すると表示される番号が増えます。","Números coloridos identificam rotas propostas, escolhem uma para ver essa rota, números brancos mostram ordem de parada, zoom para revelar mais rótulos."],
    guide: ["使用帮助","使用幫助","Help","Hilfe","Справка","도움말","ヘルプ","Ajuda"],
    guideTitle: ["你想做什么？","你想做什麼？","What would you like to do?","Was möchten Sie tun?","Что бы ты хотел сделать?","무엇을 할까?","何をしたいですか?","O que gostaria de fazer?"],
    helpFind: ["搜索操作和名词，例如“配车”","搜尋操作和名詞，例如“配車”","Search actions and terms","Suchaktionen und Begriffe","Поисковые действия и термины","검색 작업 및 용어","アクションと用語を検索する","Procure ações e termos."],
    whyCount: ["怎么选要建的线路？","怎麼選要建的路線？","How do I choose lines?","Wie wähle ich Linien aus?","Как выбрать линии?","노선은 어떻게 고르나요?","路線はどう選びますか？","Como escolher as linhas?"],
    whyCountBody: ["点“计算线路预览”。预览后用“条数与详情”调整推荐条数、查看覆盖明细或全选。点左侧看路线，右侧勾选决定建哪些线。最后点生成才动工。","點“計算路線預覽”。預覽後用“條數與詳情”調整推薦條數、檢視涵蓋明細或全選。點左側看路線，右側勾選決定建哪些線。最後點生成才動工。","Calculate a preview. Pick a line on the map to see its streets and stops. Check the routes you want and build when ready.","Berechnen Sie die Vorschau. Klicken Sie auf eine Linie, um ihren Verlauf und ihre Halte zu sehen. Wählen Sie die gewünschten Linien zum Anlegen aus.","Рассчитайте предпросмотр. Нажмите на линию, чтобы увидеть её улицы и остановки. Отметьте те линии, которые хотите создать.","먼저 미리보기를 계산하세요. 지도에서 노선을 눌러 경유 도로와 정류장을 확인하고, 만들 노선을 선택하세요.","プレビューを計算します。地図で路線を選び、通る道路と停留所を確認します。作成したい路線を選んでください。","Calcule a prévia. Clique na linha para ver o trajeto e as paradas. Marque as linhas que deseja criar."],
    whyCover: ["覆盖率高，为什么还有人等车？","涵蓋率高，為什麼還有人等車？","Why do people wait with high coverage?","Warum warten die Leute mit hoher Deckung?","Почему люди ждут с высоким покрытием?","왜 사람들은 높은 적용을 기대합니까?","カバー率が高くても待ち客が出るのはなぜ？","Por que as pessoas esperam com alta cobertura?"],
    whyCoverBody: ["覆盖率估算有多少次出行可以从起点步行上车、搭公交再走到目的地。乘客是否选择公交、能否及时上车，还取决于车次和路况。","涵蓋率估算有多少次出行可以從起點步行上車、搭公車再走到目的地。乘客是否選擇公車、能否及時上車，還取決於車次和路況。","Coverage estimates whether trips can reach a destination by walking and riding. Frequency and traffic still affect waiting and actual ridership.","Die Abdeckung schätzt, ob die Ziele zu Fuß und mit dem Bus erreichbar sind. Takt und Verkehr wirken sich auf die Wartezeit und das tatsächliche Fahrgastaufkommen aus.","Охват показывает, можно ли добраться до цели пешком и на автобусе. Интервалы и движение влияют на время ожидания и фактическое число пассажиров.","서비스 범위는 도보와 버스로 목적지에 갈 수 있는지를 추정한 값입니다. 실제 대기 시간과 이용객 수는 배차 간격과 도로 상황에 따라 달라집니다.","カバー範囲は徒歩とバスで目的地に行けるかを推計します。待ち時間や実際の利用者数は運行間隔と渋滞の影響を受けます。","A cobertura estima se é possível chegar ao destino a pé e de ônibus. A frequência e o trânsito influenciam a espera e o número real de passageiros."],
    whyCounts: ["实测出行和估算需求有什么区别？","實測出行和估算需求有什麼區別？","Recorded trips and estimates","Aufgenommene Fahrten und Schätzungen","Записанные поездки и оценки","기록된 통행과 추정 통행","記録した移動と推定した移動","Viagens gravadas e estimativas"],
    whyCountsBody: ["实测是一段时间里采到的出行记录，同一人往返会有多条。估算用住宅、工作地和学校补足通勤信息。优先级会影响选线排序。","實測是一段時間裡採到的出行記錄，同一人往返會有多條。估算用住宅、工作地和學校補足通勤資訊。優先順序會影響選線排序。","A return journey can produce several recorded trips. Homes, workplaces and schools supplement the sample with estimated commutes. Priorities affect route ranking.","Eine Rückfahrt kann mehrere aufgezeichnete Reisen produzieren. Häuser, Arbeitsplätze und Schulen ergänzen die Probe mit geschätzten Kommuten.","Обратное путешествие может привести к нескольким зарегистрированным поездкам. Дома, рабочие места и школы дополняют выборку с предполагаемыми поездками. Приоритеты влияют на ранжирование маршрутов.","한 번 왕복할 때도 통행이 여러 건 기록될 수 있습니다. 주거지·직장·학교를 바탕으로 출퇴근과 통학을 추정해 기록을 보완합니다. 우선순위는 노선 후보의 순서에 반영됩니다.","往復の移動が複数件に分かれて記録されることがあります。住居・職場・学校から推定した通勤や通学で記録を補います。優先度は路線案の順位に反映されます。","Uma ida e volta pode gerar vários registros de viagem. Moradias, empregos e escolas ajudam a estimar deslocamentos e a complementar a amostra. As prioridades influenciam a ordem das linhas propostas."],
    whySave: ["每次读档都要再跑一天吗？","每次讀檔都要再跑一天嗎？","Do I need a full day?","Brauche ich einen ganzen Tag?","Нужен ли мне полный день?","나는 하루를 필요로합니까?","一日は必要ですか?","Preciso de um dia inteiro?"],
    whySaveBody: ["可以随时预览。采到的最近一个游戏日的出行随城市保存。想反复比较，先另存一份城市，每次读这份存档。","可以隨時預覽。採到的最近一個遊戲日的出行隨城市儲存。想反覆比較，先另存一份城市，每次讀這份存檔。","Preview at any time. The latest game day of trips is saved with the city. Save a copy and reload it to compare experiments.","Vorschau zu jeder Zeit. Der neueste Spieltag der Ausflüge wird mit der Stadt gespeichert. Speichern Sie eine Kopie und laden Sie es erneut, um Experimente zu vergleichen.","Просмотр в любое время. Последний игровой день поездок сохраняется с городом. Сохраните копию и перезагрузите ее для сравнения экспериментов.","언제든지 미리 볼 수 있습니다. 최근 게임 내 하루의 통행 기록은 도시 저장 파일에 함께 저장됩니다. 복사본을 저장했다가 불러오면 여러 계획을 비교할 수 있습니다.","プレビューはいつでも作れます。ゲーム内の直近 1 日分の移動記録は街のセーブデータに保存されます。セーブを複製して読み込めば、複数の案を比べられます。","Gere uma prévia a qualquer momento. Os registros de viagens do último dia de jogo são salvos com a cidade. Salve uma cópia e recarregue-a para comparar planos."],
    whyKinds: ["干线、支线、快线和专线怎么选？","幹線、支線、快線和專線怎麼選？","Which type of line do I need?","Welche Art von Linie brauche ich?","Какой тип линии мне нужен?","어떤 종류의 노선이 필요한가요?","必要なラインの種類は?","Que tipo de linha eu preciso?"],
    whyKindsBody: ["干线连接主要客流方向，长距干线连接相隔较远的地区。支线接附近乘客，快线减少中途停靠。枢纽专线把你选的机场、火车站或港口作为固定一端。","幹線服務主要出行方向，長距幹線連接較遠的地區。支線接送附近的乘客，快線減少中途停靠。接駁專線會以選定的機場、火車站或客運港口附近作為固定的一端。","Trunks serve main flows. Long trunks span distant areas. Feeders collect local riders. Express lines skip some stops. A shuttle has a fixed terminal near a selected airport, station or port.","Hauptlinien decken die wichtigsten Wege ab. Lange Hauptlinien verbinden entfernte Gebiete. Zubringerlinien bedienen die Umgebung. Expresslinien lassen einige Halte aus. Zubringer zu Verkehrsknoten haben einen festen Endpunkt in der Nähe des gewählten Flughafens, Bahnhofs oder Hafens.","Магистральные линии обслуживают основные потоки поездок. Дальние магистральные линии связывают удалённые районы. Подвозящие линии обслуживают соседние кварталы. Экспрессы пропускают часть остановок. У линии к узлу фиксированная конечная рядом с выбранным аэропортом, вокзалом или портом.","간선은 주요 통행을, 장거리 간선은 멀리 떨어진 지역을 연결합니다. 지선은 지역 승객을 모으며 급행은 일부 정류장을 건너뜁니다. 거점 연결 노선에는 선택한 공항, 역 또는 항만 근처의 고정 종점이 있습니다.","幹線は主な移動を支え、長距離幹線は離れた地域を結びます。支線は地域の利用者を幹線につなぎ、急行は一部の停留所を通過します。連絡路線の終点は選んだ空港、駅、港のそばに固定されます。","Linhas troncais atendem aos fluxos principais. As de longa distância unem áreas afastadas. As alimentadoras recolhem passageiros locais. As expressas pulam algumas paradas. A linha de ligação tem ponto final fixo perto do aeroporto, da estação ou do porto escolhido."],
    whyDelta: ["多建一条线，到底帮了谁？","多建一條線，到底幫了誰？","What does a new line add?","Was bringt eine neue Linie?","Что даёт новая линия?","새 노선을 추가하면 무엇이 달라지나요?","新しい路線を追加すると何が変わりますか？","O que uma nova linha acrescenta?"],
    whyDeltaBody: ["看全市公交对比中的新增和失去，再看每条线移除后会少覆盖多少趟。两条线共同完成的换乘可能在两边都计入。","看全市公車對比中的新增和失去，再看每條線移除後會少涵蓋多少趟。兩條線共同完成的換乘可能在兩邊都計入。","Compare trips gained and lost citywide. Removing one line shows the trips that depend on it. Transfers can depend on both lines.","Vergleichen Sie stadtweit gewonnene und verlorene Fahrten. Der Wegfall einer Linie zeigt, welche Fahrten von ihr abhängen. Eine Umsteigefahrt kann zwei Linien benötigen.","Сравните добавленные и потерянные поездки по всему городу. При исключении линии видно, какие поездки от неё зависят. При пересадке могут понадобиться две линии.","시 전체에서 버스로 갈 수 있게 된 통행과 갈 수 없게 된 통행을 비교합니다. 노선을 빼면 그 노선이 필요한 통행을 볼 수 있습니다. 환승에는 두 노선이 모두 필요할 수 있습니다.","市全体で利用可能になった移動と、利用できなくなった移動を比較します。路線を外すと、その路線に頼っていた移動が分かります。乗り継ぎに 2 路線が必要な場合があります。","Compare as viagens ganhas e perdidas na cidade. Ao retirar uma linha, veja as viagens que dependem dela. Uma baldeação pode depender de duas linhas."],
    whyFleet: ["配车时，实际车辆、计划和目标分别是什么？","配車時，實際車輛、計劃和目標分別是什麼？","Actual, planned and target buses","Tatsächliche, geplante und Zielbusse","Реальные, запланированные и целевые автобусы","실제, 계획 및 대상 버스","実際のバス・計画・標的バス","Ônibus em circulação, planejados e solicitados"],
    whyTrials: ["如何试改线路和回退？","如何試改路線和回退？","How do trials work?","Wie funktioniert der Probebetrieb?","Как устроена пробная эксплуатация?","시험은 어떻게 작동합니까?","試験運行の仕組みは？","Como funcionam os testes?"],
    whyTrialsBody: ["在“线路管理”选中模组线路，点“试改线路”。自动化页面可分别授权调整停站、合并拆分、替换故障站和自动决定。每次只试一个方案。试运行中可以接管、保留或回退，最终确认会删除另一套线路。缺站、锁定或已手改的线路需先检查。","在「路線管理」選擇由模組管理的路線，按「試改路線」。可在自動化設定分別允許調整停靠站、合併或拆分路線、替換故障站及自動決定結果。每次只試一個方案。試營運時可接手決定保留或復原，最後確認會刪除未採用的路線。","Open Service and try a change on a managed line. Enable each permission separately in Automation. One trial at a time. Take control before a decision to keep or undo it. Final confirmation removes the other version.","Wählen Sie eine verwaltete Linie unter „Linien“ und öffnen Sie „Änderungen testen“. Die Berechtigungen werden unter „Automatik“ einzeln erteilt. Es läuft jeweils ein Test. Sie können die Entscheidung selbst übernehmen. Die endgültige Bestätigung löscht die nicht gewählten Linien.","Выберите управляемую линию в разделе «Линии» и откройте пробные изменения. Разрешения выдаются отдельно в разделе «Автоматика». Одновременно можно проводить одно испытание. Вы можете сами принять решение. После подтверждения линии из другого варианта удаляются.","노선 화면에서 관리 중인 노선을 선택해 변경을 시험하세요. 자동화 권한은 각각 켤 수 있습니다. 한 번에 하나만 시험합니다. 결과를 직접 결정할 수 있으며, 최종 확정 시 선택하지 않은 쪽의 노선은 삭제됩니다.","「路線」で管理中の路線を選び、変更を試します。各権限は「自動化」で個別に許可します。試験は一度に 1 件です。結果を手動で決めることもできます。最終確定すると、選ばなかった側の路線は削除されます。","Abra Linhas, escolha uma linha gerenciada e teste uma alteração. Em Automação, autorize cada ação separadamente. Só um teste por vez. Você pode decidir qual versão manter. A confirmação final exclui as linhas da outra opção."],
    whyService: ["怎样给一条线改车数或票价？","怎樣給一條線改車數或票價？","How do I change service on one line?","Wie ändere ich den Service auf einer Linie?","Как поменять услугу на одной линии?","한 줄에 서비스를 변경하는 방법?","特定の路線の車両数や運賃を変えるには？","Como faço para mudar de serviço em uma linha?"],
    whyServiceBody: ["在“线路管理”选线路，点击“配车与票价”。手动配车按当前行程设置发车间隔。模组线路也能单独保存昼夜目标，选“按客流增减”后会随排队情况调整。两种方式冲突时手动优先。票价填 0 即免费，自动化不会调价。","在「路線管理」選擇路線，開啟「配車與票價」。手動配車會依目前行程設定發車間隔，並優先於日夜配車計畫。由模組管理的路線可分別儲存日夜配車目標，也可選擇按客流增減。票價填 0 即免費，自動化不會更改票價。","Choose a line in Service and open Fleet & fares. A manual headway overrides the day/night plan. On managed lines choose fixed targets or adapt to demand. A fare of 0 makes rides free. Automation never changes the fare.","Öffnen Sie in „Linien“ den Abschnitt „Flotte & Tarif“. Ein manueller Takt hat Vorrang vor dem Tag-Nacht-Plan. Für verwaltete Linien stehen feste Buszahlen und bedarfsgerechte Zuteilung zur Wahl. Fahrpreis 0 bedeutet kostenlose Fahrten. Die Automatik ändert keine Fahrpreise.","Выберите линию и откройте «Парк и тариф». Заданный вручную интервал важнее плана на день и ночь. Для управляемых линий можно задать число автобусов или распределять их по спросу. Тариф 0 даёт бесплатный проезд. Автоматика тариф не меняет.","노선을 선택한 뒤 차량 및 요금을 여세요. 수동 운행 간격은 주야간 계획보다 우선합니다. 관리하는 노선은 고정 대수나 수요에 따른 배차를 선택할 수 있습니다. 요금 0은 무료이며, 자동화는 요금을 변경하지 않습니다.","路線を選び「車両と運賃」を開きます。手動設定の運行間隔は昼夜計画より優先されます。管理中の路線は固定台数か需要に応じた配車を選べます。運賃 0 は無料です。自動運行で運賃は変わりません。","Escolha uma linha e abra Frota e tarifa. O intervalo manual tem prioridade sobre o plano diurno e noturno. Em linhas gerenciadas, use metas fixas ou ajuste pela demanda. Tarifa zero dá viagens gratuitas. A automação não altera a tarifa."],
    whyFleetBody: ["实际车辆是当前分给这条线的车。计划是该时段保存的用车数。按排队调车时，模组会根据候车情况调整发车间隔，实际派车由游戏完成。","實際營運車輛由遊戲分配。配車計畫顯示這個時段儲存的目標台數。視客流增減時，模組會調整發車間隔，必要時向遊戲要求更多車輛。","Actual buses are assigned by the game. The plan is the saved target for this period. Queue-based dispatch adjusts headways to request more buses when needed.","Die tatsächlich eingesetzten Busse weist das Spiel zu. Der Plan enthält die gespeicherte Zielzahl für diesen Zeitraum. Die bedarfsgerechte Zuteilung kann den Takt verkürzen, um bei Warteschlangen mehr Busse anzufordern.","Автобусы на линию выпускает игра. План указывает целевое число машин на это время суток. Если образуется очередь, мод может сократить интервал, чтобы запросить больше автобусов.","실제 차량 배정은 게임에서 처리합니다. 계획에는 현재 시간대의 목표 대수가 저장됩니다. 대기열이 길어지면 모드가 운행 간격을 줄여 버스를 더 요청할 수 있습니다.","実際の配車はゲームが行います。計画は現在の時間帯の目標台数です。待ち客が多い場合、MOD が運行間隔を短くしてバスの追加を要求します。","O jogo atribui os ônibus que circulam. O plano mostra a meta salva para esse período. Se houver filas, o mod pode encurtar os intervalos para solicitar mais ônibus."],
    whyRisk: ["追加、替换和清理有什么区别？","追加、替換和清理有什麼區別？","Add, replace or clear?","Hinzufügen, ersetzen oder klar?","Добавить, заменить или очистить?","추가, 대체 또는 명확?","追加、交換またはクリア?","Adicionar, substituir ou limpar?"],
    whyRiskBody: ["追加保留旧线。替换先暂停可替换的模组线路，试用后可以恢复。全图清理会永久移除所选范围内的对象，包括手绘线或受保护线路。","追加保留舊線。替換先暫停可替換的模組路線，試用後可以恢復。全圖清理會永久移除所選範圍內的物件，包括手繪線或受保護路線。","Add keeps existing lines. Replacement pauses eligible lines during a trial with an undo option. Citywide cleanup permanently removes items in scope, including protected services.","Beim Hinzufügen bleiben bestehende Linien erhalten. Beim Ersetzen werden geeignete Mod-Linien für den Testbetrieb pausiert und können wiederhergestellt werden. Die stadtweite Bereinigung löscht die ausgewählten Objekte endgültig, auch selbst erstellte oder geschützte Linien.","При добавлении действующие линии сохраняются. При замене подходящие линии мода приостанавливаются на время пробной эксплуатации. Их можно восстановить. Очистка по всему городу безвозвратно удаляет объекты в выбранном диапазоне, включая линии игрока и защищённые линии.","추가하면 기존 노선은 유지됩니다. 교체 시험 중에는 교체 대상 모드 노선을 일시 정지하며 나중에 복원할 수 있습니다. 시 전체 정리는 보호 노선과 직접 만든 노선을 포함해 선택 범위의 항목을 영구적으로 삭제합니다.","追加では既存路線を維持します。置き換えの試験中は対象の MOD 路線を一時停止し、後で復元できます。市全体の削除は、手動で作成した路線や保護中の路線も含め、指定範囲の項目を完全に削除します。","Ao adicionar, as linhas existentes são mantidas. Durante o teste de substituição, as linhas elegíveis do mod ficam suspensas e podem ser restauradas. A limpeza municipal apaga permanentemente os itens do escopo escolhido, inclusive linhas manuais ou protegidas."],
    whyRepair: ["何时该重算行车路径？","何時該重算行車路徑？","When should I retry routing?","Wann sollte ich wieder routing?","Когда стоит пересчитать путь движения?","언제 경로를 다시 계산해야 하나요?","いつ運行経路を再計算すればよいですか？","Quando recalcular o trajeto?"],
    whyRepairBody: ["道路变化后先等游戏寻路。若线路仍中断，可重算原站之间的路径。单个站点被拆除时，点“试改线路 → 寻找替代站”。可复用附近站台或选择新址补建。无法安全接通时，保留原线。排队和缺车请先查发车与车库。","道路變更後先等遊戲重新計算路徑。若路線仍不通，可以重新計算原有站點間的路徑。停靠站遺失時，從「試改路線」選擇「尋找替代站」，可使用附近的站點或確認新建。路線若一直排隊，請檢查發車間隔與車庫。","Wait for the game after a road change. Retry if a connection stays broken. For one missing stop, open Try changes → Find a replacement. Reuse a nearby stop or approve a new one. For queues, check departures and depots.","Warten Sie nach einem Straßenumbau auf die Neuberechnung durch das Spiel. Besteht die Störung weiter, berechnen Sie den Fahrweg erneut. Bei fehlender Haltestelle unter „Änderungen testen“ einen Ersatz suchen und eine nahe Haltestelle verwenden oder einen Neubau bestätigen. Bei Warteschlangen Takt und Depots prüfen.","После изменения дороги дождитесь пересчёта. Если разрыв сохранился, повторите расчёт пути. Если остановка пропала, в пробных изменениях выберите поиск замены. Используйте соседнюю остановку или одобрите новую. При очередях проверьте интервалы и депо.","도로를 바꾸면 게임에서 경로를 다시 계산할 때까지 기다리세요. 문제가 계속되면 경로를 다시 계산하세요. 정류장이 사라졌다면 노선 변경 시험에서 대체 정류장을 찾아 기존 정류장을 사용하거나 새 정류장 설치를 승인하세요. 대기열이 길면 배차 간격과 차고지를 확인하세요.","道路を変更した後は、ゲームの経路再計算を待ちます。問題が続けば再計算してください。停留所がない場合は路線変更の試験から代替を探し、近くの停留所を使うか新設を承認します。待ち列が長いときは運行間隔と車庫を確認してください。","Após mudar uma via, espere o jogo recalcular o trajeto. Se a interrupção continuar, recalcule. Se faltar um ponto, procure uma substituição em Testar alterações. Reutilize um ponto próximo ou aprove um novo. Se houver filas, verifique os intervalos e as garagens."],
    whyLock: ["保护线路和退出管理有何区别？","保護路線和退出管理有何區別？","Protect or stop managing?","Was ist der Unterschied zwischen Schutz und Übergabe?","Защитить или перестать управлять?","보호 또는 중지 관리?","管理を保護または停止しますか?","Proteger ou parar de administrar?"],
    whyLockBody: ["保护可随时解除，模组仍显示这条线的客流。退出管理会永久移交游戏，线路继续运行，模组停止跟踪。","保護可隨時解除，模組仍顯示這條線的客流。退出管理會永久移交遊戲，路線繼續執行，模組停止跟蹤。","Protection is reversible and keeps monitoring active. Handing a line back to the game ends tracking permanently.","Die Sperre lässt sich aufheben, und die Beobachtung läuft währenddessen weiter. Wird die Linie vollständig ans Spiel übergeben, endet die Beobachtung dauerhaft.","Защиту можно снять. Наблюдение при этом продолжается. При передаче линии игре наблюдение прекращается навсегда.","보호 설정은 해제할 수 있고 이용 기록은 계속 수집합니다. 노선을 게임에 넘기면 모드는 데이터 수집을 영구적으로 중단합니다.","保護は解除でき、保護中も運行状況を記録します。路線をゲームに引き渡すと、MOD による記録は完全に終了します。","A proteção é reversível e mantém o monitoramento. Ao devolver a linha ao jogo, o mod para de monitorá-la permanentemente."],
    whyMap: ["怎么找公交到不了的地方？","如何找出公車服務缺口？","Where are the gaps?","Wo sind die Lücken?","Какие поездки не охвачены?","버스로 갈 수 없는 곳은 어디인가요?","どこに未対応の移動がありますか？","Onde estão as lacunas?"],
    whyMapBody: ["切到“需求”看覆盖情况。“查找缺口”优先定位未覆盖出行最多的起点。缩小时可能合并附近的点。大点表示出行多，双色表示同处既有已覆盖也有未覆盖的出行。","切換到「需求」查看公車可達範圍。「查找缺口」會先定位未涵蓋出行最多的起點。縮小時，鄰近的點可能合併顯示。圓點越大，代表出行越多。同一處出現兩種顏色，表示該處既有已涵蓋、也有未涵蓋的出行。","Find gaps visits origins with the most missed trips. Larger circles mean more trips. Two colors at one origin mean some journeys are served and others are missed.","„Lücken finden“ springt zu den Startpunkten mit den meisten nicht bedienten Fahrten. Größere Kreise stehen für mehr Fahrten. Zwei Farben zeigen, dass am selben Punkt ein Teil der Fahrten bedient wird.","Поиск пробелов показывает места отправления с наибольшим числом необслуженных поездок. Чем больше круг, тем больше поездок. Два цвета означают, что из этой точки обслуживается только часть поездок.","서비스 공백 찾기는 연결되지 않는 통행이 가장 많은 출발지부터 보여 줍니다. 원이 클수록 통행량이 많습니다. 한 지점에 두 색이 있으면 일부 통행만 버스를 이용할 수 있다는 뜻입니다.","不足を探すと、対応できない移動が多い出発地から確認できます。円が大きいほど移動数が多く、2 色ある場所では一部の移動だけが対応済みです。","Buscar lacunas leva às origens com mais viagens sem atendimento. Círculos maiores indicam mais viagens. Duas cores no mesmo ponto indicam que apenas parte das viagens é atendida."],
    whyDistances: ["线路长度和步行距离怎么算？","路線長度和步行距離怎麼算？","How are route and walking distances measured?","Wie werden Routen und Gehdistanzen gemessen?","Как измеряются маршруты и пешеходные расстояния?","노선과 도보 거리는 어떻게 측정됩니까?","ルートと歩く距離はどのように測定されますか?","Como se medem as distâncias de percurso e caminhada?"],
    whyDistancesBody: ["往返公里数沿公交行驶道路累计，含返回首站的一段。步行距离沿可步行路网计算。选择自动会沿用基于当前路网的距离。","往返公里數沿公車行駛道路累計，含返回首站的一段。步行距離沿可步行路網計算。選擇自動會沿用依據目前路網計算的距離。","Round trips follow the bus path back to the first stop. Walking distances follow pedestrian paths. Automatic distances follow the current road network.","Die Umlauflänge folgt dem Fahrweg bis zurück zur ersten Haltestelle. Fußwege werden entlang des Fußwegenetzes gemessen. Automatische Werte richten sich nach dem aktuellen Netz.","Длина полного рейса считается по пути автобуса с возвращением к первой остановке. Пешие расстояния измеряются по пешеходным путям. Автоматические значения зависят от текущей дорожной сети.","왕복 길이는 첫 정류장으로 돌아오는 구간까지 실제 버스 경로를 따라 계산합니다. 도보 거리는 보행로를 따라 잽니다. 자동 값은 현재 도로망을 기준으로 정합니다.","往復距離は、最初の停留所に戻る区間を含め、バスの走行経路に沿って測ります。徒歩距離は歩行経路に沿って測ります。自動設定は現在の道路網を基準にします。","A extensão do circuito segue o trajeto do ônibus até retornar à primeira parada. A distância a pé segue os caminhos de pedestres. Os valores automáticos usam a rede viária atual."],
    fleetTool: ["查看运营","檢視營運","Service","Betrieb","Эксплуатация","운영","運行","Operação"],
    diagnostics: ["线路管理","逐線營運診斷","Line operations","Liniendiagnose","Диагностика линий","노선 진단","路線診断","Diagnóstico de linhas"],
    manageLine: ["查看原因和调车方式","檢視原因和調車方式","Details and dispatch","Details und Fahrzeugzuteilung","Сведения и распределение автобусов","상세 정보 및 배차","詳細と配車","Detalhes e frota"],
    showQueue: ["有人排队","有人排隊","Waiting","Wartende","Ожидают","대기 승객","待ち合わせ","Esperando."],
    lineNumber: ["{n} 路","{n} 路","Line {n}","Linie {n}","Линия {n}","{n}번 노선","ライン {n}","Linha de ônibus {n}"],
    findLine: ["输入线路编号","輸入路線編號","Find a line number","Finden Sie eine Zeilennummer","Поиск по номеру линии","노선 번호 검색","行番号を検索する","Encontre um número de linha."],
    prioritySort: ["优先看故障","優先看故障","Faults first","Fehler zuerst","Первые ошибки","오류 첫 번째","故障は最初に","Primeiro as falhas."],
    queueSort: ["候车人数最多","候車人數最多","Most waiting","Am meisten warten","Большинство ждет","대기 인원 많은 순","ほとんどの待ち合わせ","A maioria espera."],
    issuesCount: ["{n} 条需关注","{n} 條需關注","{n} need attention","{n} brauchen Aufmerksamkeit","{n} - внимание","{n} 주의 사항","{n} 必要性の注意","{n} precisa de atenção."],
    boardCount: ["车上乘客","車上乘客","On board","an Bord","На борту","탑승 중","ボード上","A bordo."],
    stationQueue: ["站内候车","站內候車","Waiting","Wartende","Ожидают","대기 승객","待ち合わせ","Esperando."],
    actualFleet: ["实际车辆","實際車輛","Assigned buses","Zugeteilte Busse","Назначенные автобусы","승용차","割り当てられたバス","Ônibus designados"],
    avgTime: ["平均已等候","平均已等候","Time waiting","Zeit warten","Время ожидания","시간 대기","時間待ち時間","Tempo esperando."],
    minuteUnit: ["游戏分钟","遊戲分鐘","game min","Spiel min","игровой мин","게임 분","ゲーム分","Jogo min."],
    vehicleUnit: ["辆","輛","buses","Busse","автобусов","대","台","ônibus"],
    personUnit: ["人","人","riders","Fahrgäste","пассажиров","명","人","passageiros"],
    queueState: ["持续排队","持續排隊","Persistent queues","Dauerhafte Warteschlangen","Постоянные очереди","주변 명소 보기","待ち客がたまっています","Filas persistentes"],
    inService: ["正常运营","正常營運","In service","In Betrieb","В эксплуатации","운행 중","運行中","Em operação"],
    statusReady: ["已有车辆","已有車輛","Vehicles assigned","Fahrzeuge zugewiesen","Назначенные транспортные средства","차량 할당","割り当てられた車","Veículos designados."],
    noVehicle: ["尚未发车","尚未發車","No buses assigned","Kein Bus zugewiesen","Автобус не назначен","차량 미배정","車両未割当","Nenhum ônibus atribuído"],
    pathBroken: ["线路中断","路線中斷","Broken route","Unterbrochen","Прервано","중단됨","途絶","Interrompida"],
    missingAccess: ["检查乘客能否上车","檢查乘客能否上車","Check boarding access","Zugang prüfen","Проверить доступ","접근 확인","徒歩接続を確認","Verificar acesso"],
    offDuty: ["当前时段停运","當前時段停運","Off duty","Außer Betrieb","Сейчас не работает","운행 중지","運休中","Fora de operação"],
    routing: ["游戏正在寻路","遊戲正在尋路","Routing","Fahrweg wird berechnet","Расчёт маршрута","운행 경로 계산 중","経路探索中","Roteando"],
    sustainedQueue: ["持续排队","持續排隊","Persistent queues","Dauerhafte Warteschlangen","Постоянные очереди","주변 명소 보기","待ち客がたまっています","Filas persistentes"],
    noPassengers: ["连续多次空车","持續無乘客","Repeatedly empty","Wiederholsam leer","Неоднократно пустой","반복적으로 빈","繰り返し空","Repetidamente vazio."],
    inaccessible: ["乘客接入异常","接入異常","Boarding problem","Ein Boarding Problem","Проблема с посадкой","승차 접근 문제","搭乗の問題","Problema de embarque."],
    outcome: ["当前情况","當前情況","What’s happening","Aktueller Schritt","Что происходит","무슨 일이 일어나고있다","何が起こっているのか","O que está acontecendo?"],
    currentPlan: ["计划 {base} 辆 · 当前目标 {target} 辆","原先計畫配車 {base} 輛，目前的配車目標為 {target} 輛。","Originally planned for {base} buses. Latest dispatch target is {target}.","Ursprünglich {base} Busse geplant. Aktuelles Zuteilungsziel: {target}.","Изначально запланировано автобусов: {base}. Текущая цель: {target}.","기존 계획 {base}대 · 현재 배차 목표 {target}대","当初の計画 {base} 台 · 現在の配車目標 {target} 台","Plano original de {base} ônibus. Meta atual de {target}."],
    baseOnly: ["本时段原计划 {base} 辆。","這個時段原先計畫配車 {base} 輛。","Originally planned for {base} buses this period.","Ursprünglich für {base} Busse dieser Zeitraum geplant.","Первоначально планировалось {base} автобусов в этот период.","이 기간 {base} 버스에 대한 원래 계획.","この期間は、もともと{base}年のバスのために計画されています。","Originalmente planejado para {base} ônibus neste período."],
    underFleet: ["实际还差 {gap} 辆。可检查车库有没有空车、车辆能否驶入线路。","實際還差 {gap} 輛。可檢查車庫有沒有空車、車輛能否駛入路線。","{gap} buses below target. Check depot availability and road access.","{gap} Busse unterhalb des Ziels. Überprüfen Sie die Verfügbarkeit und den Zugang zu den Straßen.","{gap} автобусы ниже цели. Проверить наличие депо и доступ к дорогам.","대상 {gap} 버스. 드포 가용성 및 도로 액세스 확인.","{gap} 以下のバス。デポの空き状況と道路アクセスを確認してください。","Faltam {gap} ônibus para atingir a meta. Confira a disponibilidade nas garagens e o acesso pelas vias."],
    enoughFleet: ["已达到调度目标。若仍在排队，查看堵车或车辆扎堆情况。","已達到排程目標。若仍在排隊，檢視堵車或車輛扎堆情況。","Target met. Check traffic and bus bunching if queues persist.","Ziel traf. Überprüfen Sie den Verkehr und Bus-Bünde, wenn Warteschlangen bestehen bleiben.","Целевое число автобусов достигнуто. Если очереди сохраняются, проверьте пробки и не идут ли автобусы вплотную друг за другом.","차량 배정 목표를 달성했습니다. 대기열이 길면 정체나 버스 몰림을 확인하세요.","目標台数に達しています。待ち客が減らない場合は、渋滞やバスの集中を確認してください。","Cheque o tráfego e o ônibus se as filas persistirem."],
    sustainedQueueTip: ["连续多次观察到排队或等候过久。","連續多次觀察到排隊或等候過久。","Several checks found crowds or long waits.","Mehrere Kontrollen fanden Massen oder lange Wartezeiten.","Несколько проверок обнаружили толпы или долгие ожидания.","몇몇 체크는 군중 또는 긴 대기를 발견했습니다.","いくつかのチェックは、群衆または長い待ち時間を発見しました。","Vários cheques encontraram multidões ou longas esperas."],
    queueAuto: ["排队触发了加车目标，模组会尝试缩短发车间隔。","排隊觸發了加車目標，模組會嘗試縮短髮車間隔。","Queue-based dispatch aims to shorten the gap between buses.","Bei langen Warteschlangen kann der Takt verkürzt werden.","При длинных очередях мод старается уменьшить интервал между автобусами.","대기열이 길면 차량 간격을 줄이는 방향으로 배차합니다.","待ち客が増えると運行間隔を短くするよう調整します。","Quando as filas crescem, o mod procura reduzir o intervalo entre ônibus."],
    noPassengersTip: ["多次检查时车上和站内都没人。先看线路经过的住宅与目的地，再查站点是否方便步行到达。","多次檢查時車上和站內都沒人。先看路線經過的住宅與目的地，再查站點是否方便步行到達。","Recent checks found no riders or queues. Check origins, destinations and walking access.","Bei den letzten Prüfungen gab es weder Fahrgäste noch Wartende. Prüfen Sie Startorte, Ziele und Fußwege.","При последних проверках не было пассажиров и очередей. Проверьте отправления, назначения и подходы к остановкам.","최근 확인에서 승객이나 대기 인원이 없었습니다. 출발지, 목적지, 도보 접근을 확인하세요.","最近の確認では乗客も待ち客もいません。出発地・目的地と徒歩経路を確認してください。","As últimas verificações não encontraram passageiros nem filas. Confira origens, destinos e acesso a pé."],
    noVehicleTip: ["线路处于运营时段。检查公交车库是否有车，以及车辆能否开到这条线。","路線處於營運時段。檢查公車庫是否有車，以及車輛能否開到這條線。","Service is scheduled. Check depot capacity and a drivable path to the line.","Der Service ist geplant. Überprüfen Sie die Depotkapazität und einen anfahrbaren Pfad zur Linie.","Запланировано обслуживание. Проверка депо и управляемого пути к линии.","운행이 예정되어 있습니다. 차고지에 여유 차량이 있는지, 차량이 노선까지 갈 수 있는지 확인하세요.","サービスは予定されています。デポの容量とラインへの派手なパスをチェックしてください。","Verifique a capacidade do depósito e o caminho para a linha."],
    pathBrokenTip: ["部分站点之间无法通行。可前往现场查看道路，补回被拆掉的站，再重算路径。","部分站點之間無法通行。可前往現場檢視道路，補回被拆掉的站，再重算路徑。","Inspect roads between stops. Restore missing stops before retrying.","Inspizieren Sie die Straßen zwischen den Haltestellen. Speichern Sie fehlende Haltestellen vor der Wiederaufnahme.","Проверяйте дороги между остановками. Восстановите недостающие остановки перед повторным движением.","중지 사이에 도로를 검사합니다. 복원하기 전에 누락 된 중지를 복원하십시오.","停留所間の道路を確認してください。停留所がなくなっている場合は復旧してから経路を再計算します。","Inspecione as estradas entre as paradas, restaure as paradas antes de tentar novamente."],
    missingAccessTip: ["检查站台、步行通道和站间连接。可前往现场查看，或让游戏重新寻路。","檢查公車站、人行通道和站點之間的連接。可前往現場查看，或重新計算路徑。","Check platforms, walking access and connections between stops. Inspect the area or retry routing.","Prüfen Sie Haltestellen, Fußwege und Verbindungen zwischen den Halten. Sehen Sie sich die Umgebung an oder berechnen Sie die Verbindung erneut.","Проверьте остановки, пеший доступ и связи между ними. Осмотрите участок или пересчитайте маршрут.","정류장, 도보 접근, 정류장 간 연결을 확인하세요. 주변을 살펴보거나 경로를 다시 계산하세요.","停留所、徒歩でのアクセス、停留所間の接続を確認してください。周辺を調べるか経路を引き直せます。","Verifique os pontos, o acesso a pé e as conexões entre as paradas. Inspecione a área ou recalcule o trajeto."],
    offDutyTip: ["查看游戏里的线路开关和昼夜运营时间。","檢視遊戲裡的路線開關和晝夜營運時間。","Check the line switch and service hours in the game.","Prüfen Sie im Spiel, ob die Linie aktiv ist und zu diesen Zeiten fährt.","Проверьте переключатель линий и часы обслуживания в игре.","게임에서 운행 여부와 운행 시간을 확인하세요.","ゲーム内のラインスイッチとサービス時間を確認してください。","Verifique o interruptor de linha e horas de serviço no jogo."],
    routingTip: ["等游戏完成寻路后再检查这条线。","等遊戲完成尋路後再檢查這條線。","Wait for the game to finish calculating paths.","Warten Sie auf das Spiel, um die Berechnungspfade zu beenden.","Дождитесь, пока игра завершит вычисление путей.","계산 경로를 완료하기 위해 게임을 기다립니다.","ゲームがパスを計算するのを待ちます。","Espere o jogo terminar de calcular os caminhos."],
    accessBrief: ["{access}/{stops} 站连接步行通道 · {boarding} 辆正在上客","{access}/{stops} 站連線步行通道 · {boarding} 輛正在上客","Walking links at {access}/{stops} stops · {boarding} buses boarding","Gehverbindungen bei {access}/{stops} Haltestellen · {boarding} Busse","Прогулочные звенья на остановках {access}/{stops} · посадка автобусов {boarding}","{access}/{stops} 정류장 도보 링크 · {boarding} 버스 탑승","{access}/{stops}バス停・{boarding}バス乗り場で歩くリンク","Links de caminhada em {access}/{stops} paradas · {boarding} ônibus embarcando"],
    levelHint: ["最近 {samples} 次检查，最高 {peakWaiting} 人候车","最近 {samples} 次檢查，最高 {peakWaiting} 人候車","Last {samples} checks · peak queue {peakWaiting}","Letzte {samples} Kontrollen · Spitzenwarte {peakWaiting}","Последние проверки {samples} · пиковая очередь {peakWaiting}","마지막 {samples} 체크 · 피크 큐 {peakWaiting}","直近 {samples} 回の確認・最大待ち客数 {peakWaiting} 人","Últimos {samples} cheques · fila de pico {peakWaiting}"],
    lineActions: ["线路操作","路線操作","Line actions","Linienaktionen","Линейные действия","노선 작업","ラインアクション","Ações de linha."],
    locate: ["前往线路位置","定位","Show in city","In der Stadt zeigen","Шоу в городе","도시에서 보기","街の地図で表示","Show na cidade"],
    locateNote: ["关闭面板，把镜头移到异常路段或首站附近。","關閉面板，把鏡頭移到異常路段或首站附近。","Close the planner and center on the fault or first stop.","Schließen Sie den Planer und die Mitte auf dem Fehler oder ersten Stopp.","Закройте планировщик и сосредоточьтесь на неисправности или первой остановке.","플래너를 닫고 결함 또는 첫 번째 중지에 센터.","プランナーを閉じて、問題のある場所または最初の停留所を街の地図の中央に表示します。","Feche o planejador e centralize na falha ou primeira parada."],
    lock: ["保护这条线","鎖定","Protect line","Schutzlinie","Защитная линия","보호 선","保護ライン","Protejam a linha."],
    lockNote: ["保留客流监测，暂停模组调车、修复和普通替换。","保留客流監測，暫停模組調車、修復和普通替換。","Keep monitoring. Pause dispatch, repairs and regular replacement.","Beobachtung fortsetzen. Automatische Zuteilung, Reparaturen und regulären Ersatz für diese Linie pausieren.","Наблюдение продолжится. Автоматическое назначение автобусов, ремонт и обычная замена линии приостанавливаются.","이용 기록은 계속 수집합니다. 이 노선의 자동 배차, 복구 및 일반 교체는 일시 정지합니다.","運行状況の記録は続けます。この路線の自動配車、修復、通常の置き換えは一時停止します。","O monitoramento continua. O ajuste automático de frota, os reparos e a substituição regular desta linha são suspensos."],
    unlock: ["解除线路保护","解除鎖定","Remove protection","Schutz entfernen","Удалить защиту","보호 기능","保護の削除","Remova a proteção."],
    unlockNote: ["允许模组按当前设置管理这条线。","允許模組按當前設定管理這條線。","Allow the current management settings to apply.","Erlauben Sie den aktuellen Management-Einstellungen.","Разрешить применять текущие настройки управления.","현재 관리 설정을 적용할 수 있습니다.","現在の管理設定を適用することを可能にします。","Permita que as configurações atuais de gerenciamento se apliquem."],
    repair: ["重算站间路径","修復此線","Retry routing","Fahrweg neu berechnen","Пересчитать маршрут","경로 다시 계산","経路を再計算","Recalcular trajeto"],
    repairNote: ["请求游戏刷新行车和乘客路径，保留原站序。","請求遊戲重新整理行車和乘客路徑，保留原站序。","Refresh driving and boarding paths. Keep the stop order.","Fahr- und Einstiegswege neu berechnen. Die Reihenfolge der Haltestellen bleibt erhalten.","Пересчитать путь автобуса и подход к посадке. Порядок остановок сохраняется.","운행 경로와 승차 접근 경로를 다시 계산합니다. 정차 순서는 유지합니다.","運行経路と乗車までの経路を引き直します。停車順は維持します。","Recalcula o trajeto e o acesso ao embarque. A ordem das paradas é mantida."],
    transfer: ["交还游戏管理","交還遊戲管理","Hand over to game","Übernehmen Sie das Spiel","Передай игру","게임에 손","ゲームを手渡す","Entregue-se ao jogo."],
    releaseHelp: ["永久停止模组跟踪和调度，已有线路继续运行。此操作无法撤回。","永久停止追蹤和自動配車。路線會繼續營運。這項操作無法復原。","Permanently stop tracking and dispatch. The line stays in service. This cannot be undone.","Beobachtung und automatische Fahrzeugzuteilung dauerhaft beenden. Die Linie bleibt in Betrieb. Das lässt sich nicht rückgängig machen.","Наблюдение и автоматическое назначение автобусов прекращаются навсегда. Линия продолжит работу. Это действие необратимо.","이 노선의 데이터 수집과 자동 배차를 영구적으로 중단합니다. 노선 운행은 계속되며, 이 작업은 되돌릴 수 없습니다.","この路線の記録と自動配車を完全に終了します。路線の運行は続きます。この操作は取り消せません。","Encerra permanentemente o monitoramento e o ajuste automático da frota. A linha continua em operação. Essa ação não pode ser desfeita."],
    editExplain: ["把当前名称和站序作为新的保护基准，保留主动设置的锁定。","確認後，路線會使用目前的名稱及停靠順序繼續管理。手動鎖定仍有效。","Use the current name and stops as the new reference. Explicit locks stay.","Verwenden Sie den aktuellen Namen und stoppt als neue Referenz. Explicit locks bleiben.","Используйте текущее имя и остановитесь как новая ссылка. Явные замки остаются.","현재 이름과 정차 순서를 기준으로 사용합니다. 직접 설정한 잠금은 유지됩니다.","現在の名前を使用して、新しい参照として停止します。 明示的なロックは滞在します。","Use o nome atual e pare como a nova referência."],
    fleetMode: ["选择怎样调车","選擇配車方式","Choose how to dispatch buses","Fahrzeugzuteilung auswählen","Выбрать режим распределения автобусов","배차 방식 선택","配車方式を選ぶ","Escolher como distribuir os ônibus"],
    inherit: ["沿用全城设置","沿用全市設定","Follow city","Folgen der Stadt","Следуй за городом","도시 선택","市街地へ","Siga a cidade."],
    inheritNote: ["以后更改全城设置，这条线也会跟着变。","以後更改全城設定，這條線也會跟著變。","Changes to city settings will apply here.","Änderungen in den Stadteinstellungen finden Sie hier.","Изменения в настройках города будут применяться здесь.","도시 설정 변경은 여기에 적용됩니다.","市街地の設定の変更はこちらをご覧ください。","Mudanças nas configurações da cidade serão aplicadas aqui."],
    manual: ["由游戏或手动设置","遊戲調度或手動配車","Game or manual control","Spiel oder manuelle Steuerung","Игра или ручное управление","게임 또는 수동 제어","ゲームまたは手動制御","Jogo ou controle manual."],
    manualNote: ["模组不改配车。可在单条线手动设车辆数。","由遊戲負責配車。也可在「配車與票價」指定固定車輛數。","The mod leaves dispatch to the game. You can set a fixed fleet per line.","Das Spiel übernimmt die Fahrzeugzuteilung. Sie können für jede Linie eine feste Zahl vorgeben.","Автобусы назначает игра. Для каждой линии можно задать фиксированное число.","배차는 게임에서 처리합니다. 노선별로 고정 차량 수를 직접 설정할 수 있습니다.","配車はゲーム側が行います。路線ごとに固定台数を指定できます。","O jogo distribui os ônibus. Você pode definir uma quantidade fixa por linha."],
    baseFleet: ["按昼夜计划","日夜配車計畫","Day/night plan","Tag/Nacht Plan","План дня/ночи","당일/밤 플랜","日帰りプラン","Plano dia/noite"],
    baseFleetNote: ["白天和夜间分别用计划车辆数。排队变化时不加减。","白天和夜間分別使用規劃的車輛數。候車人數變化時不會增減。","Use the planned day and night targets without reacting to queues.","Die geplante Buszahl für Tag und Nacht gilt unabhängig von der Länge der Warteschlangen.","Число автобусов берётся из дневного и ночного плана и не меняется из-за очередей.","대기 인원에 따른 조정 없이 설정된 주간·야간 차량 수를 적용합니다.","昼夜それぞれ計画どおりの台数で運行し、待ち客が増減しても台数を変えません。","Usa as quantidades planejadas para o dia e para a noite, sem alterar a frota em função das filas."],
    adaptive: ["昼夜计划 + 客流调车","晝夜計畫＋依客流調整","Day/night plan + ridership","Tag/Nacht + Nachfrage","День/ночь + спрос","주야간 계획 + 수요 반영","昼夜計画 + 需要に応じた配車","Plano diurno/noturno + demanda"],
    adaptiveNote: ["以昼夜计划为基础，持续排队且车厢拥挤才分批加车。手动配车优先。","以晝夜計畫為基礎，持續排隊且車廂擁擠才分批加車。手動配車優先。","Start from the day/night plan. Add buses in small batches for sustained queues and crowded vehicles. Manual targets take priority.","Starten Sie vom Tages-/Nachtplan. Fügen Sie Busse in kleinen Chargen für anhaltende Warteschlangen und überfüllte Fahrzeuge hinzu.","Начните с плана дня/ночи. Добавьте автобусы небольшими партиями для устойчивых очередей и многолюдных транспортных средств. Ручные цели имеют приоритет.","낮/밤 계획에서 시작하십시오. 지속된 큐 및 군중한 차량을 위한 작은 배치에 있는 버스를 추가하십시오. 수동 표적은 우선권을 가지고 갑니다.","昼夜それぞれの計画台数をもとに運行します。待ち客や車内の混雑が続く場合は少しずつ増車します。手動の台数指定が優先されます。","Comece do plano dia/noite, adicione ônibus em pequenos lotes para filas sustentadas e veículos lotados, alvos manuais têm prioridade."],
    gamePolicy: ["手动配车优先。解除后，模组线路会恢复所选的调度方式。","遊戲中手動指定的車輛數優先。解除後，由模組沿用已選的配車方式。","The game's vehicle count overrides dispatch. Clear that policy to use mod dispatch.","Die im Spiel festgelegte Fahrzeugzahl hat Vorrang. Heben Sie sie auf, um die Fahrzeugzuteilung des Mods zu nutzen.","Число автобусов, заданное в игре, имеет приоритет. Отмените эту настройку, чтобы автобусы распределял мод.","게임에서 지정한 차량 수가 우선합니다. 모드에서 배차하려면 게임의 해당 설정을 해제하세요.","ゲームで指定した車両数が優先されます。MOD で配車するにはゲーム側の設定を解除してください。","A quantidade de ônibus definida pelo jogo tem prioridade. Desative esse ajuste para usar a distribuição do mod."],
    editedLine: ["检测到改名或改站，已暂停自动管理。","名稱或站序已修改，暫停自動管理。","Name or stops edited. Management paused.","Name oder Stops editiert. Management paused.","Наименование или остановка редактирования. Менеджмент остановился.","이름이나 정차 순서가 수정되어 자동 관리가 일시 정지되었습니다.","名前または編集を中止します。 管理が乱用しました。","O nome ou a ordem das paradas mudou. O gerenciamento automático está pausado."],
    lockedLine: ["锁定保护中","鎖定保護中","Protected","geschützt","защищенный","보호 중","保護された保護","Protegido."],
    actualPolicy: ["当前生效","目前套用的方式","In effect","Wirkung","Фактически","현재 적용 중","効果で","De fato."],
    coverageDefinition: ["覆盖率表示能坐公交到达的出行比例。真实乘车人数见「运营报告」。","涵蓋率表示能坐公車到達的出行比例。真實乘車人數見「營運報告」。","Estimated share of trips reachable on selected lines. Check Service for actual ridership.","Geschätzter Anteil an Fahrten, die auf ausgewählten Busrouten erreichbar sind.","Расчётная доля поездок, для которых подходят выбранные линии. Фактическое число пассажиров можно посмотреть в разделе управления линиями.","선택한 노선으로 목적지에 갈 수 있을 것으로 추정되는 통행의 비율입니다. 실제 승객 수는 노선 관리에서 확인하세요.","選んだ路線で目的地へ行けると見込まれる移動の割合です。実際の利用者数は路線管理で確認できます。","Estimativa da proporção de viagens que podem ser feitas nas linhas selecionadas. Veja o número real de passageiros em Gerenciar linhas."],
    planRate: ["预计可乘公交","預計可乘公車","Reachable trips","Abdeckung der Auswahl","Охват выбранных","선택 예상 커버리지","選択した路線のカバー率","Cobertura da seleção"],
    previewWeighted: ["按出行优先级加权后，覆盖率为 {count}%。","按出行優先順序加權後，涵蓋率為 {count}%。","Coverage after applying your trip priorities is {count}%.","Mit den gewählten Fahrtprioritäten beträgt die Abdeckung {count} %.","С учётом выбранных приоритетов охват поездок составляет {count}%.","가중 수요 커버리지 {count}%","設定した移動目的の優先度を反映したカバー率は {count}% です。","A cobertura após aplicar suas prioridades de viagem é de {count}%."],
    rolling: ["保留最近一个游戏日，随城市存档保存。随时可以预览。","保留最近一個遊戲日，隨城市存檔儲存。隨時可以預覽。","The last game day is saved with the city. Preview at any time.","Die Fahrtdaten des letzten Spieltags werden mit der Stadt gespeichert. Eine Vorschau ist jederzeit möglich.","В сохранении города остаются записи поездок за последний игровой день. Предпросмотр можно рассчитать в любое время.","게임 내 최근 하루 동안 기록된 통행은 도시 저장 파일에 함께 저장됩니다. 언제든지 미리 볼 수 있습니다.","ゲーム内の直近 1 日分の移動記録は街のセーブデータに保存されます。プレビューはいつでも作成できます。","Os registros do último dia de jogo são salvos com a cidade. Você pode gerar uma prévia a qualquer momento."],
    previewIntro: ["先计算预览，再从地图挑选线路。","先計算預覽，再從地圖挑選路線。","Preview service, then choose lines on the map.","Abdeckung prüfen und Routen zum Erstellen wählen.","Просмотрите охват и выберите маршруты для создания.","커버리지를 확인하고 생성할 노선을 선택하세요.","カバレッジを確認し、生成する路線を選択してください。","Veja a cobertura e escolha as rotas a gerar."],
    mapCovered: ["已覆盖起点","已涵蓋的出發點","Covered origins","Bediente Startpunkte","Обслуженные точки отправления","이용 가능한 출발지","バスで行ける移動の出発地","Origens atendidas"],
    mapMissed: ["未覆盖起点","未涵蓋的出發點","Uncovered origins","Unbediente Startpunkte","Необслуженные точки отправления","이용할 수 없는 출발지","利用できない出発地","Origens sem atendimento"],
    gapJump: ["查找缺口","查詢缺口","Find gaps","Lücken finden","Найдите пробелы","갭 찾기","ギャップを見つける","Encontrem lacunas."],
    gapNext: ["下一处缺口","下一處缺口","Next gap","Nächste Lücke","Следующий Разрыв","다음 갭","次のギャップ","Próximo intervalo."],
    gapFound: ["第 {rank} 处 · 这里有 {missed} 趟出行无法乘公交到达","第 {rank} 處 · 這裡有 {missed} 趟出行無法乘公車到達","Gap {rank} · {missed} trips cannot reach their destination by bus","Lücke {rank} · {missed} Fahrten können ihr Ziel nicht mit dem Bus erreichen","Пробел {rank} · Поездок без доступного маршрута на автобусе: {missed}","공백 {rank} · 통행 {missed}건이 버스로 목적지에 갈 수 없습니다","不足 {rank} · {missed} 件の移動はバスで目的地に行けません","Lacuna {rank} · {missed} viagens não chegam ao destino de ônibus"],
    mapUsage: ["点线路看站序 · 拖动平移 · 滚轮缩放","點路線看站序 · 拖動平移 · 滾輪縮放","Click a line for stops · Drag to pan · Scroll to zoom","Linie für Haltestellen anklicken · Karte ziehen · Scrollen zum Zoomen","Нажмите на линию, чтобы увидеть остановки · Перетаскивайте карту · Колесо меняет масштаб","노선을 눌러 정류장 보기 · 드래그하여 이동 · 스크롤하여 확대 또는 축소","路線をクリックして停留所を表示 · ドラッグで移動 · スクロールで拡大・縮小","Clique na linha para ver paradas · Arraste para mover · Role para ampliar ou reduzir"],
    focusReturn: ["返回全部线路","返回全部路線","Show all lines","Alle Linien anzeigen","Показать все линии","모든 노선 표시","すべての路線を表示","Mostrar todas as linhas"],
    headingLock: ["跟随镜头","跟隨鏡頭","Follow camera","Kameraausrichtung übernehmen","Следовать","따라가기","カメラの向きに合わせる","Seguir a câmera"],
    showStops: ["显示站点","顯示站點","Show stops","Haltestellen anzeigen","Остановки","정류장","停留所","Paradas"],
    lineHint: ["地图数字对应右侧方案编号","地圖數字對應右側方案編號","Map numbers match the route list","Kartennummern entsprechen der Routenliste","Номера карт соответствуют списку маршрутов","지도 번호는 노선 리스트에 일치합니다","地図番号はルートリストに一致します","Os números do mapa batem com a lista de rotas."],
    guideTool: ["使用帮助","使用幫助","Help","Hilfe","Справка","도움말","ヘルプ","Ajuda"],
    directHint: ["按勾选的线路和站序生成。游戏找不到行车路径时会保留线路，请在“线路管理”里检查。","按勾選的路線和站序生成。遊戲找不到行車路徑時會保留路線，請在“路線管理”裡檢查。","Build the selected lines in the chosen stop order. If routing fails, the line stays in place. Check Service for details.","Erstellt die gewählten Linien mit der festgelegten Haltestellenfolge. Kann kein Fahrweg berechnet werden, bleibt die Linie auf der Karte. Details stehen unter „Linien“.","Создаёт выбранные линии с заданным порядком остановок. Если путь не удастся проложить, линия останется на карте. Подробности — в управлении линиями.","선택한 노선을 지정한 정차 순서대로 만듭니다. 경로를 찾지 못한 노선도 지도에 남습니다. 자세한 내용은 노선 관리에서 확인하세요.","選んだ路線を指定した停車順で作成します。経路を引けなかった路線も地図に残ります。詳細は路線管理で確認してください。","Cria as linhas selecionadas na ordem de paradas escolhida. Se o trajeto falhar, a linha fica no mapa. Veja os detalhes em Gerenciar linhas."],
    priorityHint: ["优先级越高，越优先把线路安排到这类出行经过的地方。调低后仍会考虑这类出行。","優先順序越高，越優先把路線安排到這類出行經過的地方。調低後仍會考慮這類出行。","Higher priorities favor routes serving those trips. Lower priority still includes these trips.","Linien für Fahrten mit höherer Priorität werden bevorzugt. Fahrten mit niedriger Priorität bleiben in der Planung.","Линии, обслуживающие более важные поездки, получают преимущество. Поездки с низким приоритетом тоже учитываются.","우선순위가 높은 통행을 지원하는 노선이 먼저 선택됩니다. 낮은 우선순위의 통행도 계획에 포함됩니다.","優先度が高い移動に対応する路線が優先されます。優先度が低い移動も計算に含まれます。","Linhas que atendem viagens de maior prioridade são favorecidas. As viagens de menor prioridade também entram no cálculo."],
    noServiceYet: ["当前还没有可查看的模组线路。","當前還沒有可檢視的模組路線。","No managed lines yet.","Noch keine verwalteten Linien.","Управляемых линий пока нет.","아직 관리되지 않았습니다.","管理中のバス路線はまだありません。","Nenhuma linha ainda."],
    brief_autoSuggest: ["推荐新线","推薦新線","Suggestions","Vorschläge","Предложения","노선 제안","提案","Sugestões"],
    brief_autoRepair: ["恢复行车","恢復行車","Rerouting","Rückgewinnung","Пересчёт маршрута","경로 다시 계산","リルーティング","Reencaminhando"],
    brief_autoExpand: ["增建线路","增建路線","Expansion","Erweiterung","расширение","노선 추가","路線の追加","Expansão"],
    brief_autoImprove: ["调整停站","調整停站","Stop changes","Haltestellen anpassen","Прекратить изменения","정차 조정","変更の停止","Pare de mudar."],
    brief_autoStructure: ["合并拆分","合併拆分","Merge/split","Verschmelzung/Split","Слияние/разделение","노선 합치기·나누기","マージ/スプリット","Mesclar/dividir"],
    brief_autoRelocate: ["修复补站","修復補站","Stop recovery","Keine Erholung","Прекратить восстановление","복구 중지","回復を止めて下さい","Pare de se recuperar."],
    brief_autoJudge: ["自动定去留","自動決定去留","Trial decisions","Testbetrieb auswerten","Решения по испытаниям","시험 운행 평가","試験運行の判定","Avaliar operações em teste"],
    modeLegend: ["放大查看站点 · 绿色可达 · 橙色有缺口","放大查看站點 · 綠色可達 · 橙色有缺口","Zoom for stops · green reachable · orange gaps","Vergrößern für Haltestellen. Grün: erreichbar. Orange: keine Verbindung.","Увеличьте масштаб для остановок · зелёный — доступно · оранжевый — пробелы","중지를위한 줌 · 녹색 도달 가능 · 오렌지 갭","拡大で停留所を表示。緑は対応済み、オレンジは未対応。","Zoom para paradas. Green alcançável. Buracos laranja."],
    howPick: ["点左侧看走向，右侧选是否生成","點左側看走向，右側選是否建立","Select a route to inspect it, tick to build","Wählen Sie eine Route, um sie zu inspizieren, tick to build","Выберите маршрут, чтобы осмотреть его, кликните, чтобы построить","노선을 눌러 살펴보고, 만들 노선을 선택하세요.","それを検査するためのルートを選択, チェックする","Selecione uma rota para inspecioná-lo, tique a construir"],
    walkEstimate: ["按所选线路估算的出行可达性。","依所選路線估算出行可達性。","Estimated access using the selected lines.","Geschätzte Erreichbarkeit mit den ausgewählten Linien.","Оценка доступности по выбранным линиям.","선택한 노선을 이용한 통행 가능성을 추정합니다.","選択した路線を使った到達可能性の推計です。","Estimativa de acesso usando as linhas selecionadas."],
    shortDefault: ["按编号","按編號","By ID","Nummer","Номер","번호순","番号順","Número"],
    shortImpact: ["按影响","按影響","Impact","Effekt","Влияние","영향순","影響順","Impacto"],
    reachShort: ["预计可达","預計可達","Estimated coverage","Geschätzte Abdeckung","Расчётный охват","도달 가능","到達可能","Cobertura estimada"],
    networkHome: ["线网规划","線網規劃","Plan","Plan","Сеть","계획","計画","Plano"],
    serviceTab: ["线路管理","路線管理","Lines","Linien","Линии","노선","路線","Linhas"],
    autoTab: ["自动运营","自動營運","Automation","Automatik","Автоматика","자동 운영","自動化","Automação"],
    report: ["运营报告","營運報告","Report","Bericht","Отчёт","보고서","レポート","Relatório"],
    adjustRoutes: ["条数与详情","條數與詳情","Plan options","Optionen","Параметры","설정","詳細","Opções"],
    goList: ["返回名单","返回名單","Back to list","Zur Liste","К списку","목록","一覧に戻る","Voltar à lista"],
    streetView: ["线网","線網","Network","Netz","Сеть","노선망","路線網","Rede"],
    demandView: ["需求","需求","Demand","Bedarf","Спрос","수요","需要","Demanda"],
    layers: ["图层","圖層","Layers","Ebenen","Слои","레이어","レイヤー","Camadas"],
    onlyLine: ["单线 · {n} 号线","單線 · {n} 號線","Line {n}","Linie {n}","Линия {n}","{n}번","{n} 系統","Linha de ônibus {n}"],
    networkScope: ["仅显示这条线路；需求点按全部已选线路统计。","僅顯示這條路線。需求點依所有已選路線統計。","Showing one line. Demand dots reflect all selected lines.","Eine Linie angezeigt. Die Nachfragepunkte gelten für alle ausgewählten Linien.","Показана одна линия. Точки спроса учитывают все выбранные линии.","선택한 노선 하나를 표시합니다. 수요 점은 선택한 모든 노선을 기준으로 계산합니다.","路線を 1 本表示しています。需要点は選択したすべての路線を集計しています。","Exibindo uma linha. Os pontos de demanda consideram todas as linhas selecionadas."],
    cluster: ["附近合计","附近合計","Area total","Gesamt","Всего по участку","지역 합계","エリア合計","Área total"],
    noDataTip: ["暂无实测出行，可按住宅、岗位和学校估算。","還沒有實測出行。可以先按住宅、崗位和學校估算。","No trips yet. Start with an estimate based on homes, jobs and schools.","Noch keine Reisen. Beginnen Sie mit einer Schätzung basierend auf Häusern, Jobs und Schulen.","Путешествий пока нет. Начните с оценки, основанной на домах, рабочих местах и школах.","아직 통행 기록이 없습니다. 주거지·직장·학교를 바탕으로 통행을 추정해 시작하세요.","移動の記録がまだありません。住居・職場・学校をもとにした推定で始められます。","Comece com uma estimativa baseada em casas, empregos e escolas."],
    selectionCount: ["已选 {n} / {total} 条","已選 {n} / {total} 條","{n} of {total} selected","{n} von {total} gewählt","Выбрано {n} из {total}","{total}개 중 {n}개 선택","{total} 本中 {n} 本選択","{n} de {total}"],
    saveAndPlan: ["保存并重新规划","儲存並重新規劃","Save and replan","Speichern und neu planen","Сохранить и пересчитать","저장 후 다시 계획","保存して再計算","Salvar e recalcular"],
    saveFailed: ["设置未保存，请检查输入再试。","設定未儲存，請檢查輸入再試。","Could not save. Check the values and retry.","Eingaben prüfen und erneut speichern.","Проверьте значения и повторите.","입력 확인 후 다시 저장하세요.","入力を確認し再度保存してください。","Confira os valores e tente novamente."],
    notApplied: ["设置未应用，重算将更新名单","設定未應用，重算將更新名單","Unsaved changes · replanning updates the list","Änderungen noch nicht aktiv","Изменения не применены","변경 사항 미적용","変更は未反映です","Alterações não aplicadas"],
    originalPlan: ["按原预览生成 {count} 条","按原預覽生成 {count} 條","Build {count} from original preview","{count} aus alter Vorschau bauen","Создать по старому плану ({count})","기존 계획대로 {count}개 생성","元の案で {count} 本作成","Criar {count} do plano anterior"],
    originalReplace: ["沿用原预览，检查替换范围","沿用原預覽，檢查替換範圍","Check replacement with original preview","Ersetzung mit der ursprünglichen Vorschau prüfen","Проверить прежний план","기존 계획 확인","元のプレビューを使って入れ替えを確認","Verificar a substituição com a prévia original"],
    draftService: ["有未应用的调整，切换线路会保留","有未應用的調整，切換路線會保留","Unsaved changes kept while switching lines","Ungespeicherte Änderungen bleiben beim Linienwechsel im Entwurf erhalten.","Несохранённые изменения сохраняются как черновик при переключении между линиями.","다른 노선을 선택해도 저장하지 않은 변경은 초안으로 남습니다.","路線を切り替えても、未保存の変更は下書きに残ります。","Alterações não salvas ficam no rascunho ao trocar de linha."],
    inUse: ["当前 {v}","當前 {v}","Current {v}","Aktueller Stand {v}","{v} год","현재 {v}","流れ {v}","Atual {v}"],
    overview: ["概览","概覽","Overview","Übersicht","Обзор","개요","概要","Visão geral"],
    pendingElsewhere: ["待处理的建议或试运行属于其他线路（{n}）。当前线路不会被修改。","另有路線試營運等待確認（{n}）。這條路線不受影響。","Another line has a pending trial ({n}). This line is unaffected.","Eine andere Linie ({n}) befindet sich im Testbetrieb. Diese Linie ist davon nicht betroffen.","На другой линии ({n}) идёт пробная эксплуатация. Эта линия не затронута.","다른 노선({n})에서 시험 운행 중입니다. 이 노선에는 영향을 주지 않습니다.","別の路線（{n}）が試験運行中です。この路線には影響しません。","Outra linha ({n}) está em teste. Esta linha não é afetada."],
    seePending: ["去自动运营查看","去自動營運檢視","Review in Automation","Rückblick auf Automatisierung","Проверить в разделе «Автоматика»","자동화의 리뷰","オートメーションのレビュー","Revisão em Automação"],
    waitDelta: ["平均候车变化 {v} 游戏分钟","平均候車變化 {v} 遊戲分鐘","Average wait change {v} game min","Durchschnittliche Wartezeit ändern {v} Spiel min","Средняя смена ожидания {v} игровой мин.","평균 기다림 변화 {v} 게임 분","平均待機時間変更 {v} ゲーム分","Mudança média de espera {v} jogo min."],
    footprint: ["占地宽度约 {n} 米","佔地寬度約 {n} 米","Footprint approx. {n} m","Fußabdruck ca. {n} m","Отпечаток ног приблизительно {n} м","풋 프린트 대강 {n} m","フットプリント 約{n}m","Pegada aprox. {n} m"],
    whileRunning: ["暂停后停止调车、修复与规划，现有公交照常运行。","暫停後停止調車、修復與規劃，現有公車照常執行。","Pausing stops adjustments, repairs and planning. Buses stay in service.","Das Pausing stoppt Anpassungen, Reparaturen und Planung. Busse bleiben im Service.","Приостановка остановки регулировок, ремонта и планирования. Автобусы остаются в эксплуатации.","일시 정지하면 배차 조정, 복구 및 계획이 멈춥니다. 운행 중인 버스는 계속 다닙니다.","舗装は調整、修理および計画を止めます。バスはサービスにとどまります。","Ao pausar, os ajustes, os reparos e o planejamento param. Os ônibus continuam em circulação."],
    grants: ["当前权限","目前權限","Permissions","Berechtigungen","Разрешения","권한","権限","Permissões"],
    liveReport: ["共 {n} 条线路　运营车辆 {v} 辆　车上乘客 {p} 人","共 {n} 條路線　營運車輛 {v} 輛　車上乘客 {p} 人","{n} lines · {v} vehicles · {p} passengers aboard","{n} Linien · {v} Fahrzeuge · {p} Passagiere an Bord","{n} линии · {v} транспортные средства · {p} пассажиров на борту","노선 {n}개 · 차량 {v}대 · 탑승 {p}명","{n} ライン ・ {v} 車・ {p} 乗用車","{n} linhas · {v} veículos · {p} passageiros a bordo"],
    snapshotInfo: ["按异常和候车人数排序。显示本次检查的情况，点击线路查看趋势和处理建议。","按異常和候車人數排序。顯示本次檢查的情況，點選路線檢視趨勢和處理建議。","Latest check, ordered by service issues and queue size. Select a line for trends and actions.","Letzte Prüfung, sortiert nach Störungen und Zahl der Wartenden. Wählen Sie eine Linie für den Verlauf und verfügbare Aktionen.","Последняя проверка. Линии отсортированы по проблемам и длине очереди. Выберите линию для просмотра истории и действий.","최근 점검 결과를 운행 문제와 대기 인원 순으로 표시합니다. 노선을 선택해 추이와 작업을 확인하세요.","最新の確認結果です。運行上の問題と待ち客の数で並べています。路線を選んで推移や操作を確認できます。","Última verificação, ordenada por problemas de operação e tamanho das filas. Selecione uma linha para ver o histórico e as ações."],
    inspectLine: ["管理","管理","Manage","Öffnen","Открыть","열기","開く","Abrir"],
    modeBus: ["公交","公車","Bus","Bushaltestelle","Автобус","버스","バスバス","Ônibus"],
    modeTrain: ["火车","火車","Train","Zug","Поезд","(주)","トレイン","Trem."],
    modeSubway: ["地铁","地鐵","Metro","U-Bahn","Метро","지하철","メトロ","Metrô"],
    modeTram: ["有轨电车","有軌電車","Tram","Tranchen","трамвай","트램","トラム","Bonde"],
    modeShip: ["船舶","船舶","Ship","Schiff","Корабль","배송안내","船舶用船","Navio"],
    modeAirplane: ["飞机","飛機","Airplane","Flugzeug","Самолет","비행기","飛行機","Avião."],
    modeFerry: ["渡轮","渡輪","Ferry","Fähren","паром","여객선","フェリー","Balsa"],
    modeCableCar: ["缆车","纜車","Cable car","Seilbahn","кабельный автомобиль","케이블카","ケーブルカー","Teleférico"],
    modeTaxi: ["出租车","計程車","Taxi","Taxis","Такси","택시 택시","タクシー","Táxi."],
    modeHelicopter: ["直升机","直升機","Helicopter","Helikopter","вертолет","헬리콥터","ヘリコプター","Helicóptero"],
    originCounts: ["出行起点　已覆盖 {served} 趟　·　未覆盖 {missed} 趟","出行起點　已涵蓋 {served} 趟　·　未涵蓋 {missed} 趟","Origins   {served} served  ·  {missed} unserved","Ursprünge   {served} bedient  ·  {missed} unbedient","Пункты отправления   обслужено {served}  ·  не обслужено {missed}","출발지   제공 {served}  ·  미제공 {missed}","出発地  提供 {served} 件  ·  未提供 {missed} 件","Origens   {served} atendidas  ·  {missed} não atendidas"],
    focusedLine: ["单线查看　·　需求点仍按全部已选线路统计","單線檢視　·　需求點仍依所有已選路線統計","Single route view  ·  Origin coverage uses all selected routes","Ansicht einzelne Linie  ·  Ursprungsabdeckung über alle gewählten Linien","Просмотр одной линии  ·  охват пунктов отправления по всем выбранным линиям","단일 노선 보기  ·  출발지 커버리지는 선택한 모든 노선 기준","単一路線表示  ·  出発地カバレッジは選択した全路線で集計","Visualização de rota única  ·  cobertura de origens usa todas as rotas selecionadas"],
    unpicked: ["未采纳","未採納","Excluded","Ausgeschlossen","Исключено","제외됨","除外","Excluída"],
    wholeMap: ["全路网","全路網","All roads","Alle Straßen","Все дороги","모든 도로","全道路","Todas as vias"],
    backMap: ["回到地图","回到地圖","Back to map","Zurück zur Karte","Назад к карте","지도로 돌아가기","地図に戻る","Voltar ao mapa"],
    included: ["已采纳","已採納","Included","Enthalten","Включено","포함됨","採用済み","Incluída"],
    appendBrief: ["保留 {old} 条，另加 {count} 条。请检查重复。","保留原有 {old} 條，新增 {count} 條。請避免重複產生。","Keep {old} and add {count}. Check for duplicates.","Behalte {old}, füge {count} hinzu. Auf Duplikate prüfen.","Сохранить {old}, добавить {count}. Проверьте дубликаты.","{old}개 유지, {count}개 추가. 중복을 확인하세요.","{old} 件を維持し {count} 件を追加します。重複にご注意ください。","Manter {old} e adicionar {count}. Verifique duplicatas."],
    routeLimit: ["推荐条数","推薦條數","Route limit","Linienbegrenzung","Лимит маршрутов","노선 한도","路線数の上限","Limite de rotas"],
    unlimited: ["不限","不限","All","Alle","Все","전체","すべて","Todas"],
    custom: ["自定义","自訂","Custom","Benutzerdefiniert","Другое","사용자 지정","カスタム","Personalizado"],
    applyCount: ["更新","更新","Update","Aktualisieren","Обновить","업데이트","更新","Atualizar"],
    invalidLimit: ["请输入非负整数，0 表示不限。","請輸入非負整數，0 表示不限。","Enter a whole number. 0 means unlimited.","Ganze Zahl eingeben. 0 bedeutet unbegrenzt.","Введите целое число. 0 — без ограничений.","정수를 입력하세요. 0은 무제한입니다.","整数を入力してください。0 は無制限です。","Insira um número inteiro. 0 significa ilimitado."],
    weightedRate: ["估算需求覆盖率","估算需求涵蓋率","Demand coverage","Bedarfsabdeckung","Охват спроса","수요 커버리지","需要カバレッジ","Cobertura da demanda"],
    picked: ["已选线路","已選路線","Selected","Ausgewählt","Выбрано","선택됨","選択中","Selecionadas"],
    offered: ["候选线路","候選路線","Candidates","Kandidaten","Кандидаты","후보","候補","Candidatas"],
    records: ["实测出行","實測出行","Recorded trips","Aufgezeichnete Fahrten","Записанные поездки","기록된 통행","記録トリップ","Viagens registradas"],
    collection: ["已观察 {minutes} 游戏分钟","已觀察 {minutes} 遊戲分鐘","{minutes} in-game minutes observed","{minutes} Spielminuten beobachtet","Наблюдение: {minutes} игровых минут","{minutes} 게임 분 관찰됨","{minutes} ゲーム分を観測","{minutes} minutos de jogo observados"],
    tileDetails: ["覆盖明细","涵蓋明細","Breakdown","Aufschlüsselung","Разбивка","세부 내역","内訳","Detalhamento"],
    unservedCount: ["未覆盖 {count} 趟","未涵蓋 {count} 趟","{count} unserved","{count} unbedient","Не обслужено: {count}","{count}개 미제공","未提供 {count} 件","{count} não atendidas"],
    clearPicks: ["全不选","全不選","Clear","Leeren","Сбросить","지우기","クリア","Limpar"],
    searchMore: ["更多候选","更多候選","Find more","Mehr finden","Найти ещё","더 찾기","さらに検索","Buscar mais"],
    restoreChoice: ["推荐方案","推薦方案","Recommended","Empfohlen","Рекомендуемые","추천","おすすめ","Recomendadas"],
    pickAll: ["全部采纳","全部採納","Select all","Alle auswählen","Выбрать все","모두 선택","すべて選択","Selecionar todas"],
    pickHint: ["点线路查看站序","點路線查看站序","Click a route for stops","Linie anklicken für Haltestellen","Нажмите линию, чтобы увидеть остановки","노선을 클릭하면 정류장 표시","路線をクリックで停留所を表示","Clique numa rota para ver paradas"],
    zeroPicks: ["请先选择要生成的线路","請先選擇要產生的路線","Select at least one route","Mindestens eine Linie auswählen","Выберите хотя бы одну линию","노선을 하나 이상 선택하세요","路線を1つ以上選択してください","Selecione ao menos uma rota"],
    noModel: ["请至少选择一种新站点样式","請至少選擇一種新站點樣式","Select at least one stop style","Mindestens einen Haltestellenstil auswählen","Выберите хотя бы один стиль остановок","정류장 스타일을 하나 이상 선택하세요","停留所スタイルを1つ以上選択してください","Selecione ao menos um estilo de parada"],
    hubsChanged: ["专线终点有改动，请重新计算预览","專線終點有改動，請重新計算預覽","Recalculate to update shuttle terminals","Vorschau neu berechnen, um die Endpunkte der Zubringerlinien zu aktualisieren","Пересчитайте, чтобы обновить терминалы шаттлов","셔틀 종점을 갱신하려면 다시 계산하세요","シャトル終点を更新するには再計算してください","Recalcule para atualizar os terminais dos shuttles"],
    routeView: ["线路预览","路線預覽","Route preview","Linienvorschau","Предпросмотр маршрутов","노선 미리보기","路線プレビュー","Prévia das rotas"],
    startTip: ["预览不会改动现有线路。","預覽不會改動現有路線。","Previewing keeps existing routes intact.","Die Vorschau lässt bestehende Linien unverändert.","Предпросмотр не меняет существующие маршруты.","미리보기는 기존 노선을 변경하지 않습니다.","プレビューでは既存の路線は変わりません。","A prévia mantém as rotas existentes intactas."],
    adjust: ["重算预览","重算預覽","Recalculate","Neu berechnen","Пересчитать","다시 계산","再計算","Recalcular"],
    keepOld: ["追加","追加","Append","Anhängen","Добавить","추가","追加","Acrescentar"],
    replaceOld: ["替换模组线路","替換模組路線","Replace","Ersetzen","Заменить","교체","置換","Substituir"],
    emptyFleet: ["暂无运营数据","暫無營運資料","No operational data yet","Noch keine Betriebsdaten","Данных об эксплуатации пока нет","아직 운영 데이터 없음","運行データはまだありません","Sem dados operacionais ainda"],
    vehicleModels: ["公交车型","公車車型","Bus models","Busmodelle","Модели автобусов","버스 차종","バス車種","Modelos de ônibus"],
    vehicleScope: ["用于本次新建的线路。可多选，留空则由游戏选车。","套用至這次新建的路線。可複選，留空由遊戲選車。","Applies to new lines in this plan. Select one or more models or leave empty for game defaults.","Für neue Linien dieses Plans. Ein oder mehrere Modelle wählen oder die Auswahl dem Spiel überlassen.","Для новых маршрутов этого плана. Выберите модели или оставьте выбор игре.","이번에 만들 노선에 적용됩니다. 여러 차종을 고를 수 있으며, 선택하지 않으면 게임에서 결정합니다.","今回の新規路線に適用します。複数選択可。未選択の場合はゲームに任せます。","Para as novas linhas deste plano. Selecione um ou mais modelos ou deixe o jogo escolher."],
    vehicleEmpty: ["没有可选车型，请检查公交车场及其升级。","沒有可選車型，請檢查公車車庫及其升級。","No compatible models. Check bus depots and upgrades.","Keine passenden Modelle. Busdepots und Erweiterungen prüfen.","Нет подходящих моделей. Проверьте автобусные парки и улучшения.","선택할 차종이 없습니다. 버스 차고지와 업그레이드를 확인하세요.","対応車種がありません。バス車庫とアップグレードを確認してください。","Nenhum modelo compatível. Verifique as garagens de ônibus e as melhorias."],
    vehicleAuto: ["游戏默认","遊戲預設","Game default","Spielstandard","Выбор игры","게임 기본값","ゲーム既定","Padrão do jogo"],
    styleTool: ["站点样式","站點樣式","Stops","Haltestellen","Остановки","정류장","停留所","Paradas"],
    hubTool: ["枢纽专线","接駁專線","Shuttles","Zubringer zu Verkehrsknoten","Маршруты к пересадочным узлам","거점 연결 노선","連絡路線","Linhas de ligação"],
    planTool: ["规划设置","規劃設定","Settings","Einstellungen","Настройки","설정","設定","Configurações"],
    briefDetails: ["运营结果","營運結果","Results","Ergebnisse","Результаты","결과","結果","Resultados"],
    preferencesTip: ["在顶部设置专线终点、出行优先级和步行距离。","在頂部設定專線終點、出行優先順序和步行距離。","Use the top menu to set terminals, trip priorities and walking distances.","Nutze die Werkzeuge oben, um Endpunkte, Fahrtprioritäten und Fußwege festzulegen.","Инструменты сверху задают терминалы, приоритеты поездок и дистанции пешком.","상단 도구로 종점, 통행 우선순위 및 도보 거리를 설정하세요.","上のツールで終点、トリップ優先度、徒歩距離を設定します。","Use o menu superior para definir terminais, prioridades de viagem e distâncias a pé."],
    appendMode: ["追加线路","追加路線","Append","Linien hinzufügen","Добавить","추가","追加","Acrescentar"],
    replaceMode: ["替换模组线网","替換模組路網","Replace generated network","Generiertes Netz ersetzen","Заменить сгенерированную сеть","생성된 네트워크 교체","生成ネットワークを置換","Substituir rede gerada"],
    replaceHint: ["先暂停 {old} 条旧线并生成 {count} 条。可检查后恢复旧网。手绘和受保护线路保留。","先暫停 {old} 條舊線並產生 {count} 條。檢查後可還原舊網，保留手繪和受保護路線。","Pause {old} routes and create {count}. You can restore the previous network. Protected and hand-drawn routes remain.","{old} Linien pausieren, {count} erstellen. Wiederherstellung möglich. Geschützte und manuelle Linien bleiben.","Приостановить {old} маршрутов и создать {count}. Можно восстановить старую сеть. Защищённые и ручные линии сохранятся.","{old}개를 일시 중지하고 {count}개를 생성합니다. 복구할 수 있으며 보호 및 수동 노선은 유지됩니다.","{old} 路線を休止して {count} 路線を作成します。以前の路線網に戻せます。保護された路線と手動路線は維持されます。","Pausar {old} linhas e criar {count}. Pode restaurar a rede anterior. Linhas protegidas e manuais ficam."],
    reviewReplace: ["检查替换范围","檢查替換範圍","Review replacement","Netzersatz prüfen","Проверить замену сети","교체 검토","置換範囲を確認","Revisar a substituição da rede"],
    yesReplace: ["暂停 {old} 条并生成 {count} 条","暫停 {old} 條並產生 {count} 條","Pause {old} and create {count}","{old} pausieren, {count} erstellen","Приостановить {old}, создать {count}","{old}개 중지, {count}개 생성","{old} 件を休止し {count} 件を作成","Pausar {old} e criar {count}"],
    moreRoutes: ["继续搜索更多线路","繼續搜尋更多路線","Find more routes","Weitere Routen finden","Найти ещё маршруты","노선 더 찾기","さらに路線を検索","Buscar mais rotas"],
    noMore: ["当前路网与需求下已找不到新候选。","目前路網與需求下已找不到新候選。","No more candidates for this network and demand.","Keine weiteren Kandidaten für dieses Netz und diesen Bedarf.","Больше кандидатов для этой сети и спроса нет.","이 네트워크와 수요에 더 이상 후보가 없습니다.","このネットワークと需要では新しい候補はありません。","Não há mais candidatas para esta rede e demanda."],
    moreHint: ["已找到 {count} 条候选。继续搜索会保留勾选并展示新增候选，按批次计算，批次数不限。","已找到 {count} 條候選。繼續搜尋會保留勾選並顯示新增候選，按批次計算，批次數不限。","{count} candidates. Each search keeps your selection and shows additional routes. Repeat as needed.","{count} Kandidaten. Jede Suche behält deine Auswahl und zeigt zusätzliche Routen. Beliebig wiederholbar.","Кандидатов: {count}. Каждый поиск сохраняет выбор и показывает дополнительные маршруты. Повторяйте по мере необходимости.","후보 {count}개. 검색할 때마다 선택이 유지되며 추가 노선이 표시됩니다. 필요할 때 반복하세요.","候補 {count} 件。検索のたびに選択は保持され、追加の路線が表示されます。必要に応じて繰り返してください。","{count} candidatas. Cada busca mantém sua seleção e mostra rotas adicionais. Repita conforme necessário."],
    resetPicks: ["取消全部勾选","取消全部勾選","Deselect all","Alle abwählen","Снять все","모두 해제","すべて選択解除","Desmarcar todas"],
    countHint: ["切换推荐条数会更新推荐名单。重新计算预览会清空手动勾选。","切換推薦條數會更新推薦名單。重新計算預覽會清空手動勾選。","Changing the count updates recommendations. Recalculating the plan resets manual choices.","Eine geänderte Anzahl aktualisiert die Empfehlungen. Neuberechnung setzt manuelle Auswahl zurück.","Изменение количества обновляет рекомендации. Пересчёт сбрасывает ручной выбор.","개수를 바꾸면 추천이 갱신됩니다. 다시 계산하면 수동 선택이 초기화됩니다.","件数を変えるとおすすめが更新されます。再計算すると手動の選択はリセットされます。","Mudar a quantidade atualiza as recomendações. Recalcular o plano redefine as escolhas manuais."],
    measuring: ["正在重算所选线路覆盖与配车…","正在重算所選路線涵蓋與配車…","Updating coverage and fleet…","Abdeckung und Flotte werden aktualisiert …","Обновление охвата и автопарка…","커버리지와 차량 업데이트 중…","カバレッジと車両を更新中…","Atualizando cobertura e frota…"],
    chosenFleet: ["所选线路预计需 {day} 辆（日）／{night} 辆（夜）","所選路線預計需 {day} 輛（日）／{night} 輛（夜）","Estimated buses for selection · {day} day / {night} night","Geschätzte Busse für Auswahl · {day} Tag / {night} Nacht","Автобусы для выбора · {day} днём / {night} ночью","선택 예상 차량 · 주간 {day}대 / 야간 {night}대","選択の想定車両 · 昼 {day} 台 / 夜 {night} 台","Ônibus estimados para a seleção · {day} dia / {night} noite"],
    cancelPlan: ["取消本次规划","取消本次規劃","Cancel plan","Plan abbrechen","Отменить план","계획 취소","計画をキャンセル","Cancelar plano"],
    monitorNote: ["实际发车受排队、手动设置和车库影响。锁定可保护线路不被自动调整。","實際發車受排隊、手動設定和車庫影響。鎖定可防止自動調整。","Queues, manual settings and depots affect dispatch. Lock a route to prevent automatic adjustments.","Warteschlangen, Einstellungen und Depots beeinflussen den Einsatz. Sperren schützt vor automatischer Anpassung.","Очереди, настройки и депо влияют на выпуск. Блокировка защищает от автоматических изменений.","대기열, 수동 설정과 차고지가 배차에 영향을 줍니다. 잠금으로 자동 조정을 방지합니다.","待機列、手動設定、車庫が配車に影響します。ロックで自動変更を防げます。","Filas, ajustes manuais e garagens afetam o despacho. Bloqueie para evitar ajustes automáticos."],
    fleetDetail: ["在车 {aboard} 人 · 候车 {waiting} 人 · 正在上客 {boarding} 辆","在車 {aboard} 人 · 候車 {waiting} 人 · 正在上客 {boarding} 輛","{aboard} aboard · {waiting} waiting · {boarding} buses boarding","{aboard} an Bord · {waiting} wartend · {boarding} Busse beim Einsteigen","{aboard} в салоне · {waiting} ожидают · {boarding} автобусов на посадке","차내 {aboard}명 · 대기 {waiting}명 · 승차 중 {boarding}대","車内 {aboard} 人 · 待機 {waiting} 人 · 乗車中 {boarding} 台","{aboard} a bordo · {waiting} aguardando · {boarding} ônibus embarcando"],
    accessDetail: ["配车 {vehicles} / 基准 {target} · 步行接入 {access}/{stops} 站","配車 {vehicles} / 基準 {target} · 步行接入 {access}/{stops} 站","{vehicles} buses / {target} planned · {access}/{stops} stops linked","{vehicles} Busse / {target} geplant · {access}/{stops} Haltestellen verbunden","{vehicles} автобусов / план {target} · {access}/{stops} остановок связано","차량 {vehicles}대 / 계획 {target}대 · {access}/{stops}개 정류장 연결","車両 {vehicles} 台 / 計画 {target} 台 · 徒歩接続 {access}/{stops} 停留所","{vehicles} ônibus / {target} planejados · {access}/{stops} paradas conectadas"],
    brokenLeg: ["首个失败路段为第 {firstFailure} 段，共 {failed} 段失败","首個失敗路段為第 {firstFailure} 段，共 {failed} 段失敗","First failed leg {firstFailure} · {failed} failures","Erster fehlgeschlagener Abschnitt {firstFailure} · {failed} Fehler","Первый сбойный участок {firstFailure} · сбоев: {failed}","첫 실패 구간 {firstFailure} · 실패 {failed}개","最初の失敗区間 {firstFailure} · 失敗 {failed} 件","Primeiro trecho com falha {firstFailure} · {failed} falhas"],
    title: ["公交线网","公車路網","Bus network","Busnetz","Автобусная сеть","버스 네트워크","バスネットワーク","Rede de ônibus"],
    settings: ["规划设置","規劃設定","Planning settings","Planungseinstellungen","Настройки планирования","계획 설정","計画設定","Configurações de planejamento"],
    close: ["关闭线网面板","關閉路網面板","Close network panel","Netzpanel schließen","Закрыть панель сети","네트워크 패널 닫기","ネットワークパネルを閉じる","Fechar painel da rede"],
    loading: ["正在读取线网","正在讀取路網","Reading the network","Netz wird geladen","Загрузка сети","네트워크 읽는 중","ネットワークを読み込み中","Lendo a rede"],
    preview: ["计算线路预览","計算路線預覽","Preview routes","Routenvorschau","Предпросмотр маршрутов","노선 미리보기","路線プレビュー","Prévia das rotas"],
    updatePreview: ["查看该条数","查看此條數","Compare this count","Diese Anzahl vergleichen","Сравнить это число","이 개수 비교","この件数と比較","Comparar esta quantidade"],
    refreshPreview: ["重新计算预览","重新計算預覽","Recalculate preview","Vorschau neu berechnen","Пересчитать предпросмотр","미리보기 다시 계산","プレビューを再計算","Recalcular prévia"],
    applyDirect: ["直接生成所选 {count} 条线路","直接產生所選 {count} 條路線","Generate {count} selected routes as-is","{count} gewählte Routen unverändert erstellen","Создать {count} выбранных маршрутов как есть","선택한 {count}개 노선 그대로 생성","選択した {count} 路線をそのまま生成","Gerar {count} rotas selecionadas como estão"],
    recommendedOnly: ["筛选推荐线路","篩選推薦路線","Recommended routes","Empfohlene Routen","Рекомендуемые маршруты","추천 노선","おすすめ路線","Rotas recomendadas"],
    unfilteredRoutes: ["采用全部候选","採用全部候選","Use all candidates","Alle Kandidaten verwenden","Использовать всех кандидатов","모든 후보 사용","全候補を使用","Usar todas as candidatas"],
    excludeRoute: ["不采纳","不採納","Exclude","Ausschließen","Исключить","제외","除外","Excluir"],
    stopModels: ["新站点样式","新站點樣式","New stop styles","Neue Haltestellenstile","Новые стили остановок","새 정류장 스타일","新しい停留所スタイル","Novos estilos de parada"],
    stopModelsHint: ["可多选。新站从勾选样式里随机挑选，能复用的现有站点保留原样。","可多選。新站從勾選樣式裡隨機挑選，可重用的現有站點保留原樣。","New stops use a random selected style. Existing stops are reused as they are.","Neue Haltestellen nutzen einen zufälligen gewählten Stil. Bestehende Haltestellen bleiben unverändert.","Новые остановки получают случайный выбранный стиль. Существующие остановки сохраняются как есть.","새 정류장은 선택한 스타일 중 무작위로 사용됩니다. 기존 정류장은 그대로 재사용됩니다.","新設する停留所は、選んだ外観の中からランダムに設置します。既存の停留所はそのまま利用します。","Novas paradas usam um estilo selecionado aleatório. Paradas existentes são reutilizadas como estão."],
    scrollPanel: ["上下滚动设置","上下捲動設定","Scroll planner settings","Planungseinstellungen scrollen","Прокрутка настроек","계획 설정 스크롤","計画設定をスクロール","Rolar configurações"],
    clearMapLines: ["清除全地图运输线路","清除全地圖運輸路線","Clear all map transport lines","Alle Verkehrslinien der Karte löschen","Удалить все транспортные линии карты","지도의 모든 교통 노선 지우기","地図上の全交通路線を削除","Limpar todas as linhas de transporte do mapa"],
    clearMapLinesDescription: ["永久删除全市交通线路，包括手绘线路、受保护线路和其他模组的线路。车站与道路会保留。","永久刪除全市運輸路線，包括手動建立、受保護及其他模組建立的路線。車站與道路會保留。","Permanently deletes all transport lines in the city, including player-built lines, protected lines and lines from other mods. Stations and roads stay.","Löscht alle Verkehrslinien der Stadt endgültig, auch selbst erstellte, geschützte und von anderen Mods erstellte Linien. Stationen und Straßen bleiben erhalten.","Безвозвратно удаляет все транспортные линии города, в том числе созданные игроком, защищённые и добавленные другими модами. Станции и дороги сохраняются.","직접 만든 노선, 보호 중인 노선, 다른 모드가 만든 노선을 포함해 도시의 모든 교통 노선을 영구 삭제합니다. 역과 도로는 유지됩니다.","プレイヤー作成の路線、保護中の路線、ほかの MOD が作成した路線を含め、街のすべての交通路線を完全に削除します。駅と道路は残ります。","Exclui de forma permanente todas as linhas de transporte da cidade, inclusive as criadas pelo jogador, as protegidas e as de outros mods. Estações e vias serão mantidas."],
    confirmMapLines: ["确认删除所有线路","確認刪除所有路線","Delete all transport lines","Alle Verkehrslinien löschen","Удалить все линии","모든 노선 삭제","全路線を削除","Excluir todas as linhas"],
    activeLineCount: ["已生成 {count} 条","已產生 {count} 條","{count} generated","{count} erstellt","Создано: {count}","{count}개 생성됨","{count} 件生成済み","{count} geradas"],
    interruptedLines: ["{count} 条线路中断，请检查站点或道路","{count} 條路線中斷，請檢查站點或道路","{count} lines interrupted. Check roads and stops.","{count} Linien unterbrochen. Straßen und Haltestellen prüfen.","Прервано линий: {count}. Проверьте дороги и остановки.","{count}개 노선 중단. 도로와 정류장을 확인하세요.","{count} 路線が途絶しています。道路と停留所を確認してください。","{count} linhas interrompidas. Verifique ruas e paradas."],
    recalculatingLines: ["游戏正在重新寻路：{count} 条","遊戲正在重新尋路：{count} 條","Game rerouting: {count} lines","Spiel routet neu: {count} Linien","Игра перепрокладывает: {count} линий","게임 경로 재탐색: {count}개 노선","ゲームが再探索中: {count} 路線","Jogo recalculando rotas: {count} linhas"],
    previewHeading: ["公交线网规划","公車路網規劃","Bus network planner","Busnetz-Planer","Планировщик автобусной сети","버스 네트워크 플래너","バスネットワークプランナー","Planejador de rede de ônibus"],
    lineLimit: ["最多推荐几条线路","最多推薦幾條路線","Maximum recommendations","Maximale Empfehlungen","Макс. рекомендаций","최대 추천 수","おすすめ上限","Máximo de recomendações"],
    allAvailable: ["推荐条数不限","推薦條數不限","Unlimited recommendations","Unbegrenzte Empfehlungen","Без ограничений","추천 무제한","おすすめ無制限","Recomendações ilimitadas"],
    routeCount: ["最多 {count} 条","最多 {count} 條","Up to {count} routes","Bis zu {count} Routen","До {count} маршрутов","최대 {count}개 노선","最大 {count} 路線","Até {count} rotas"],
    routeList: ["线路列表","路線清單","Routes","Routen","Маршруты","노선","路線","Rotas"],
    routesSelected: ["选中 {count} 条","選中 {count} 條","{count} selected","{count} ausgewählt","Выбрано: {count}","{count}개 선택됨","{count} 件選択","{count} selecionadas"],
    covered: ["{covered} / {recorded} 趟实测出行预计可搭公交","{covered} / {recorded} 趟實測出行預計可搭公車","{covered} / {recorded} observed trips could use the network","{covered} von {recorded} erfassten Fahrten könnten das Netz nutzen","{covered} из {recorded} наблюдаемых поездок можно выполнить по этой сети","기록된 통행 {recorded}건 중 {covered}건이 버스를 이용할 수 있습니다","記録した {recorded} 件の移動のうち {covered} 件が利用可能","{covered} de {recorded} viagens observadas poderiam usar a rede"],
    evaluatedPairs: ["{covered} / {total} 对可寻路起终点得到服务","{covered} / {total} 對可尋路起終點獲得服務","{covered} / {total} routable origin–destination pairs served","{covered} / {total} routbare Start-Ziel-Paare bedient","Обслужено {covered} / {total} пар пунктов отправления-назначения","경로 탐색 가능한 출발-도착 쌍 {covered} / {total} 제공","経路探索可能な発着ペア {covered} / {total} 件を提供","{covered} / {total} pares origem-destino roteáveis atendidos"],
    demandSplit: ["进入选线 {assessed} 趟，其中 {unserved} 趟所选线路尚未服务。","進入選線 {assessed} 趟，其中 {unserved} 趟所選路線尚未服務。","{assessed} trips entered route selection. These lines leave {unserved} of them unserved.","{assessed} Fahrten in der Auswahl. Diese Linien lassen {unserved} davon unbedient.","В отборе маршрутов: {assessed} поездок. Эти линии оставляют {unserved} из них необслуженными.","노선 선택에 통행 {assessed}건을 반영했습니다. 이 노선망은 그중 {unserved}건을 지원하지 못합니다.","路線選択に {assessed} 件のトリップが入りました。これらの路線はそのうち {unserved} 件を未提供のままにします。","{assessed} viagens entraram na seleção. Estas linhas deixam {unserved} delas sem atendimento."],
    demandLoss: ["另有 {unmapped} 趟未进入选线，仍计入分母。未接入道路 {noAccess} · 同一路口 {sameNode} · 路网分离 {separate} · 行车不通 {noDrive} · 设置排除 {excluded}。","另有 {unmapped} 趟未進入選線，仍計入分母。未接入道路 {noAccess} · 同一路口 {sameNode} · 路網分離 {separate} · 行車不通 {noDrive} · 設定排除 {excluded}。","{unmapped} more trips remain in the total. Street access missing {noAccess} · same junction {sameNode} · separate networks {separate} · no driving path {noDrive} · excluded by settings {excluded}.","{unmapped} weitere Fahrten in der Summe. Straßenzugang fehlt {noAccess} · gleiche Kreuzung {sameNode} · getrennte Netze {separate} · kein Fahrweg {noDrive} · durch Einstellungen ausgeschlossen {excluded}.","Ещё {unmapped} поездок в итоге. Нет доступа к улице {noAccess} · тот же перекрёсток {sameNode} · раздельные сети {separate} · нет проезда {noDrive} · исключено настройками {excluded}.","총계에 {unmapped}개 통행 추가. 도로 접근 없음 {noAccess} · 동일 교차로 {sameNode} · 분리된 네트워크 {separate} · 주행 경로 없음 {noDrive} · 설정으로 제외 {excluded}.","ほかに {unmapped} 件が合計に含まれます。道路接続なし {noAccess} · 同一交差点 {sameNode} · 分離ネットワーク {separate} · 走行経路なし {noDrive} · 設定で除外 {excluded}。","Mais {unmapped} viagens permanecem no total. Acesso à via ausente {noAccess} · mesmo cruzamento {sameNode} · redes separadas {separate} · sem rota de condução {noDrive} · excluídas pelas configurações {excluded}."],
    unmapped: ["另有 {count} 趟出行未能对应到公交路网，仍计入总数。","另有 {count} 趟出行無法對應至公車路網，仍計入總數。","{count} trips could not be matched to bus paths and are included in the total.","{count} Fahrten konnten keinen Busrouten zugeordnet werden und sind in der Summe enthalten.","{count} поездок не удалось сопоставить с автобусными маршрутами; они учтены в общей сумме.","{count}개 통행을 버스 경로에 연결하지 못했으나 총계에 포함됩니다.","{count} 件のトリップはバス経路に対応できませんでしたが、合計には含みます。","{count} viagens não puderam ser associadas a rotas de ônibus e estão incluídas no total."],
    routeName: ["{count} 号线","{count} 號線","Route {count}","Linie {count}","Маршрут {count}","{count}번 노선","{count} 号線","Linha {count}"],
    routeFacts: ["{stops} 次停靠 · 往返约 {cycle} 公里","{stops} 次停靠 · 往返約 {cycle} 公里","{stops} stops · approx. {cycle} km per loop","{stops} Haltestellen · ca. {cycle} km pro Runde","{stops} остановок · ок. {cycle} км за круг","{stops}개 정류장 · 순환당 약 {cycle} km","{stops} か所停車 · 1 周あたり約 {cycle} km","{stops} paradas · cerca de {cycle} km por volta"],
    streetNames: ["途经道路","途經道路","Streets along the route","Straßen entlang der Route","Улицы на маршруте","경유 도로","経由道路","Vias ao longo da rota"],
    stopSequence: ["停靠顺序","停靠順序","Stop order","Haltestellenfolge","Порядок остановок","정류장 순서","停車順","Ordem das paradas"],
    unnamedStop: ["站位 {count}","站位 {count}","Stop {count}","Haltestelle {count}","Остановка {count}","정류장 {count}","停留所 {count}","Parada {count}"],
    longRoute: ["长距干线","長距幹線","Long trunk","Langstrecken-Hauptlinie","Длинная магистраль","장거리 간선","長距離幹線","Troncal longa"],
    trunkRoute: ["干线","幹線","Trunk","Hauptlinie","Магистраль","간선","幹線","Troncal"],
    feederRoute: ["支线","支線","Feeder","Zubringer","Подвозящая","지선","フィーダー","Alimentadora"],
    expressRoute: ["快线","快線","Express","Express","Экспресс","급행","急行","Expressa"],
    hubRoute: ["枢纽专线","接駁專線","Hub shuttle","Zubringer zum Verkehrsknoten","Маршрут к пересадочному узлу","거점 연결 노선","交通拠点への連絡路線","Linha de ligação a terminal"],
    hubChoices: ["指定专线终点","指定專線終點","Choose shuttle terminals","Endpunkte der Zubringerlinien wählen","Выбрать терминалы шаттлов","셔틀 종점 선택","シャトル終点を選択","Escolher terminais dos shuttles"],
    hubIntro: ["可多选。按实测到发记录向不同方向规划专线，逐条决定是否采纳。终点在枢纽临街入口附近的路边。","可多選。依實測到發記錄往不同方向規劃專線，逐條決定是否採納。終點在樞紐臨街入口附近的路邊。","Choose terminals. Observed journeys in different directions yield separate, optional shuttles to a roadside stop near the entrance.","Endpunkte wählen. Beobachtete Fahrten in verschiedene Richtungen ergeben separate, optionale Shuttles zu einer Haltestelle am Straßenrand nahe dem Eingang.","Выберите терминалы. Наблюдаемые поездки в разных направлениях дают отдельные опциональные шаттлы к придорожной остановке у входа.","종점을 선택하세요. 방향별로 관찰된 통행은 입구 근처 도로변 정류장까지 별도의 선택형 셔틀을 만듭니다.","交通拠点を選びます。記録された移動の方向ごとに、入口付近のバス停を結ぶ連絡路線を提案します。採用する路線は個別に選べます。","Escolha terminais. Viagens observadas em direções diferentes geram shuttles separados e opcionais até uma parada na beira da via perto da entrada."],
    noHubs: ["当前没有识别到客运机场、港口或火车站。","目前沒有識別到客運機場、港口或火車站。","No passenger airports, ports, or train stations were found.","Keine Passagierflughäfen, Häfen oder Bahnhöfe gefunden.","Пассажирские аэропорты, порты или вокзалы не найдены.","여객 공항, 항구 또는 기차역을 찾지 못했습니다.","旅客空港、港、駅が見つかりませんでした。","Nenhum aeroporto, porto ou estação de passageiros foi encontrado."],
    airport: ["机场","機場","Airport","Flughafen","Аэропорт","공항","空港","Aeroporto"],
    port: ["客运港口","客運港口","Passenger port","Passagierhafen","Пассажирский порт","여객 항구","旅客港","Terminal de passageiros"],
    rail: ["火车站","火車站","Train station","Bahnhof","Железнодорожная станция","철도역","鉄道駅","Estação de trem"],
    noObservedHubTrips: ["未采集到可用于规划的到发出行","未採集到可用於規劃的到發出行","No usable observed trips to or from this hub","Keine nutzbaren beobachteten Fahrten zu oder von diesem Hub","Нет пригодных наблюдаемых поездок к этому узлу или от него","이 허브로 가거나 온 유용한 통행이 관찰되지 않았습니다","このハブへの/からの利用可能な観測トリップがありません","Nenhuma viagem registrada utilizável com origem ou destino neste terminal."],
    noHubRoadRoute: ["未找到可设站并往返的公交路线","未找到可設站並往返的公車路線","No usable round-trip route with bus stops","Keine nutzbare Hin- und Rückroute mit Haltestellen","Нет пригодного кольцевого маршрута с остановками","정류장이 있는 유용한 왕복 경로를 찾지 못했습니다","停留所を伴う有効な往復経路が見つかりません","Nenhuma rota de ida e volta utilizável com paradas"],
    hubGone: ["所选枢纽已无法使用","所選樞紐已無法使用","Selected hub is no longer available","Gewählter Hub nicht mehr verfügbar","Выбранный узел недоступен","선택한 허브를 더 이상 사용할 수 없습니다","選択したハブは利用できません","O terminal selecionado não está mais disponível."],
    hubSampleCount: ["另一端候选区域有 {count} 次到发出行记录","另一端候選區域有 {count} 次到發出行記錄","{count} observed trips in the opposite terminal catchment","{count} beobachtete Fahrten im Einzugsgebiet des gegenüberliegenden Endpunkts","{count} наблюдаемых поездок в зоне противоположного терминала","반대쪽 종점 권역에 관찰된 통행 {count}건","反対側終点の範囲で {count} 件を観測","{count} viagens observadas na área do terminal oposto"],
    mapCaption: ["地图按公交路网绘制。已启用线路仍以游戏的实际行车路径为准。","地圖依公車路網繪製。已啟用路線仍以遊戲中的實際行車路徑為準。","The map shows planned road paths. Activated routes follow the game's verified paths.","Die Karte zeigt geplante Straßenwege. Aktivierte Routen folgen den vom Spiel verifizierten Wegen.","Карта показывает планируемые пути. Активированные маршруты следуют проверенным игрой путям.","지도는 계획된 도로 경로를 보여줍니다. 활성화된 노선은 게임에서 검증된 경로를 따릅니다.","地図は計画道路経路を示します。有効化された路線はゲームで検証された経路に従います。","O mapa mostra caminhos planejados. Rotas ativadas seguem os caminhos verificados pelo jogo."],
    coveredOrigins: ["已覆盖出行起点","已涵蓋出行起點","Served trip origins","Bediente Fahrtursprünge","Обслуженные пункты отправления","제공된 출발지","バスで行ける移動の出発地","Origens atendidas"],
    missedOrigins: ["未覆盖出行起点","未涵蓋出行起點","Unserved trip origins","Unbediente Fahrtursprünge","Необслуженные пункты отправления","버스로 갈 수 없는 통행의 출발지","未提供の出発地","Origens não atendidas"],
    originLegend: ["有实测时显示实测出行，否则显示估算需求。","有實測時顯示實測出行，否則顯示估算需求。","Origins represent recorded trips when available, otherwise estimated demand.","Ursprünge zeigen aufgezeichnete Fahrten, falls vorhanden, sonst geschätzten Bedarf.","Пункты отправления показывают записанные поездки, если есть, иначе оценённый спрос.","출발지는 기록된 통행이 있으면 이를, 없으면 추정 수요를 표시합니다.","出発地の点は、記録があれば実際の移動、記録がなければ推定需要を表します。","As origens mostram viagens registradas quando disponíveis; caso contrário, demanda estimada."],
    showAllRoutes: ["显示全部线路","顯示全部路線","Show all routes","Alle Routen anzeigen","Показать все маршруты","모든 노선 표시","全路線を表示","Mostrar todas as rotas"],
    followCamera: ["跟随游戏朝向","跟隨遊戲朝向","Match camera","Kamera übernehmen","Как камера","카메라 맞춤","カメラに合わせる","Igual à câmera"],
    mapReset: ["重置视角","重設視角","Reset view","Ansicht zurücksetzen","Сбросить вид","보기 초기화","表示をリセット","Redefinir visualização"],
    mapZoomIn: ["放大地图","放大地圖","Zoom in","Vergrößern","Приблизить","확대","拡大","Aproximar"],
    mapZoomOut: ["缩小地图","縮小地圖","Zoom out","Verkleinern","Отдалить","축소","縮小","Reduzir zoom"],
    mapLabel: ["公交路网和出行起点地图","公車路網與出行起點地圖","Bus network and trip origins map","Karte von Busnetz und Fahrtursprüngen","Карта автобусной сети и пунктов отправления","버스 네트워크 및 통행 출발지 지도","バスネットワークと出発地の地図","Mapa da rede de ônibus e origens de viagem"],
    mapUnavailable: ["当前游戏界面无法绘制地图。可在右侧查看线路、覆盖和站序。","目前遊戲介面無法繪製地圖。可在右側查看路線、涵蓋與站序。","The map is unavailable. Route, coverage and stop details are shown on the right.","Die Karte ist nicht verfügbar. Routen-, Abdeckungs- und Haltestellendetails stehen rechts.","Карта недоступна. Маршруты, охват и остановки — справа.","지도를 사용할 수 없습니다. 노선, 커버리지 및 정류장 정보는 오른쪽에 표시됩니다.","地図を表示できません。路線、カバレッジ、停留所の詳細は右側に表示されます。","O mapa não está disponível. Rotas, cobertura e paradas aparecem à direita."],
    moreSettings: ["规划设置","規劃設定","Planning settings","Planungseinstellungen","Настройки планирования","계획 설정","計画設定","Configurações de planejamento"],
    demandProgress: ["已检查 {checked} / {total} 对道路起终点。同起点、同终点的出行合并查路，覆盖按趟数计算。","已檢查 {checked} / {total} 對道路起終點。同起點、同終點的出行合併查路，涵蓋按趟數計算。","Checked {checked} of {total} street pairs. Trips with the same endpoints share a path lookup and count individually toward coverage.","{checked} von {total} Straßenpaaren geprüft. Fahrten mit gleichen Endpunkten teilen sich eine Wegabfrage und zählen einzeln zur Abdeckung.","Проверено {checked} из {total} пар улиц. Поездки с одинаковыми концами используют один запрос пути и учитываются по отдельности.","도로 쌍 {checked} / {total} 확인됨. 같은 출발지와 도착지의 통행은 하나의 경로 탐색을 공유하며 개별적으로 커버리지에 계산됩니다.","道路ペア {checked} / {total} 件を確認済み。同じ発着点のトリップは経路探索を共有し、カバレッジには個別に計上します。","Verificados {checked} de {total} pares de vias. Viagens com mesmos extremos compartilham uma busca de rota e contam individualmente na cobertura."],
    details: ["结果明细","結果明細","Details","Details","Подробности","세부 정보","詳細","Detalhes"],
    cleanup: ["清理","清理","Cleanup","Aufräumen","Очистка","정리","クリーンアップ","Limpeza"],
    noneYet: ["先运行一次规划，这里会显示覆盖结果。","先執行一次規劃，這裡會顯示涵蓋結果。","Run the planner to see coverage here.","Planer ausführen, um hier die Abdeckung zu sehen.","Запустите планировщик, чтобы увидеть охват.","플래너를 실행하면 여기에 커버리지가 표시됩니다.","プランナーを実行するとここにカバレッジが表示されます。","Execute o planejador para ver a cobertura aqui."],
    travelDetails: ["出行和覆盖","出行與涵蓋","Trips and coverage","Fahrten und Abdeckung","Поездки и охват","통행 및 커버리지","移動の記録とカバー範囲","Viagens e cobertura"],
    serviceDetails: ["目标和用车","目標與用車","Targets and vehicles","Ziele und Fahrzeuge","Цели и транспорт","목표 및 차량","目標と車両","Metas e veículos"],
    observedCounts: ["共采到 {observed} 趟出行。所选线路预计可覆盖 {served} 趟，仍有 {unserved} 趟未覆盖。","共記錄 {observed} 趟出行。所選路線預計可涵蓋 {served} 趟，仍有 {unserved} 趟未涵蓋。","{observed} trips recorded. The selected routes are estimated to cover {served} trips, leaving {unserved} unserved.","{observed} Fahrten wurden erfasst. Die gewählten Linien decken voraussichtlich {served} Fahrten ab. {unserved} bleiben ohne Verbindung.","Записано поездок: {observed}. По оценке выбранные линии покрывают {served} поездок. Без обслуживания остаются {unserved}.","통행 {observed}건을 기록했습니다. 선택한 노선으로 {served}건을 이용할 수 있을 것으로 예상되며, {unserved}건은 지원하지 못합니다.","記録された移動は {observed} 件です。選んだ路線で {served} 件に対応できる見込みで、{unserved} 件は未対応です。","Foram registradas {observed} viagens. Estima-se que as linhas selecionadas atendam {served}, deixando {unserved} sem atendimento."],
    observedExplained: ["能服务意味着起点和终点都能步行接到公交站，途中能直达，或按设置换乘一次。数据是出行请求，和实际乘客人数是两回事。","能服務意味著起點和終點都能步行接到公車站，途中能直達，或依設定轉乘一次。資料是出行請求，和實際乘客人數是兩回事。","A served trip can walk to and from stops and ride directly or transfer once, depending on settings. The records are trip requests rather than counts of passengers who boarded.","Eine bediente Fahrt kann zu Haltestellen laufen und direkt fahren oder einmal umsteigen, je nach Einstellungen. Die Datensätze sind Fahrtanfragen, keine Zahl der eingestiegenen Fahrgäste.","Обслуженная поездка предполагает пеший подход к остановкам и проезд напрямую или с одной пересадкой в зависимости от настроек. Записи — это запросы на поездки, а не число вошедших пассажиров.","제공되는 통행은 정류장까지 걸어가 직접 이동하거나 설정에 따라 한 번 환승할 수 있습니다. 기록은 승차한 승객 수가 아닌 통행 요청입니다.","乗車前と降車後に徒歩で移動でき、直通または設定で許可した 1 回の乗り換えで目的地に行ける移動を数えます。ここでは移動の希望を集計します。実際の乗車回数は運行レポートで確認できます。","Uma viagem conta como atendida quando é possível ir a pé até o ponto, tomar um ônibus direto ou fazer uma baldeação, conforme a configuração, e ir a pé até o destino. Os dados são solicitações de viagem. O total de embarques fica no relatório de operação."],
    observedExcluded: ["有 {unrouted} 趟未能匹配线路，例如道路接入失败、两端接到同一节点，或设置排除了该出行类型。它们仍计入总出行量。","有 {unrouted} 趟未能配對路線，例如無法接入道路、起訖點接到同一節點，或設定排除了該出行類型。這些出行仍計入總量。","{unrouted} trips could not be matched to routes, for example because there was no road access, both ends mapped to the same road node, or the settings excluded that trip purpose. These trips still count toward total demand.","Für {unrouted} Fahrten wurde keine Linie ermittelt, etwa wegen fehlender Straßenanbindung, desselben Straßenknotens für Start und Ziel oder eines ausgeschlossenen Fahrtzwecks. Sie zählen weiterhin zur Gesamtnachfrage.","Не удалось сопоставить с линиями {unrouted} поездок: например, из-за отсутствия доступа к дороге, совпадения дорожного узла у начала и конца или исключённой цели поездки. Эти поездки остаются в общем спросе.","도로에 접근할 수 없거나 출발지와 목적지가 같은 도로 지점에 연결되었거나 설정에서 해당 통행 목적을 제외해 통행 {unrouted}건을 노선에 연결하지 못했습니다. 이 통행도 전체 수요에 포함됩니다.","道路に接続できない、出発地と目的地が同じ道路ノードに接続される、設定で移動目的が除外されているなどの理由で、{unrouted} 件の移動に路線を対応付けられませんでした。総需要には含まれます。","Não foi possível associar {unrouted} viagens a linhas, por exemplo, por falta de acesso viário, por origem e destino usarem o mesmo nó da via ou pela exclusão do motivo da viagem nas configurações. Essas viagens continuam na demanda total."],
    weightedCounts: ["综合需求覆盖 {weighted}%。综合需求把实测出行与通勤估算按你设的偏好合在一起。","綜合需求涵蓋 {weighted}%。綜合需求把實測出行與通勤估算依你設定的偏好合在一起。","Weighted demand coverage is {weighted}%. Your preferences mix observed trips and estimated commutes.","Gewichtete Bedarfsabdeckung {weighted}%. Deine Prioritäten mischen aufgezeichnete Fahrten und geschätzte Pendelwege.","Взвешенный охват спроса — {weighted}%. Ваши приоритеты смешивают записанные поездки и оценённые поездки на работу.","가중치를 반영한 통행 지원 비율은 {weighted}%입니다. 설정에 따라 기록된 통행과 추정한 통근·통학을 함께 반영합니다.","重み付き需要カバレッジは {weighted}% です。優先度が観測トリップと推定通勤を組み合わせます。","A cobertura ponderada da demanda é {weighted}%. Suas prioridades combinam viagens observadas e deslocamentos estimados."],
    targetExplanation: ["自动选线目标是 {target}%。除全城比例外，还会检查主要道路连通片各自是否达标。","自動選線目標是 {target}%。除了全城比例，也會檢查主要道路連通區各自是否達標。","Automatic planning aims for {target}%. It also checks coverage within each major connected road area.","Die automatische Planung zielt auf {target}%. Sie prüft die Abdeckung auch in jedem großen zusammenhängenden Straßengebiet.","Автопланирование нацелено на {target}%. Оно также проверяет охват в каждой крупной связной дорожной зоне.","자동 계획은 {target}%를 목표로 합니다. 또한 각 주요 연결 도로 권역의 커버리지도 확인합니다.","自動計画は {target}% を目標とします。主要な連結道路エリアごとのカバレッジも確認します。","O planejamento automático visa {target}%. Também verifica a cobertura em cada grande área viária conectada."],
    noTarget: ["自动选线未设最低覆盖百分比；仍会检查实际能否行车。","自動選線未設最低涵蓋百分比；仍會檢查實際能否行車。","Automatic planning has no percentage threshold. Native route verification still applies.","Für die automatische Planung gibt es keine Mindestquote. Das Spiel prüft die Fahrwege weiterhin.","У автопланирования нет порога в процентах. Проверка маршрутов игрой по-прежнему действует.","자동 계획에는 최소 비율 기준이 없습니다. 게임의 경로 검증은 그대로 적용됩니다.","自動計画には最低割合の基準がありません。ゲームの経路検証は引き続き適用されます。","O planejamento automático não tem limite percentual. A verificação de rotas do jogo ainda se aplica."],
    customCountExplanation: ["指定条数模式按能新增覆盖的需求排序，从通过游戏寻路的线路里选取。覆盖目标不限制这次启用。","指定條數模式依能新增涵蓋的需求排序，從通過遊戲尋路的路線選取。涵蓋目標不限制這次啟用。","With a specific route count, verified lines are ranked by how much extra demand they serve. The automatic coverage threshold does not gate activation.","Bei fester Routenzahl werden verifizierte Linien nach zusätzlich bedientem Bedarf geordnet. Der automatische Abdeckungsschwellenwert sperrt die Aktivierung nicht.","При заданном числе маршрутов проверенные линии ранжируются по дополнительно обслуженному спросу. Порог охвата не блокирует активацию.","특정 노선 수 사용 시 검증된 노선은 추가로 제공하는 수요에 따라 순위가 매겨집니다. 자동 커버리지 기준은 활성화를 막지 않습니다.","路線数を指定すると、経路確認を通過した候補を、新たに対応できる移動が多い順に並べます。自動計画のカバー率基準を下回っていても作成できます。","Com uma quantidade fixa, as linhas verificadas são ranqueadas pela demanda adicional atendida. O limite automático de cobertura não bloqueia a ativação."],
    componentCounts: ["主要道路连通片有 {components} 个，{below} 个低于目标。一个连通片就是公交车能沿道路互相到达的一片区域。","主要道路連通區有 {components} 個，{below} 個低於目標。連通區指公車能沿道路互相到達的一片區域。","{below} of {components} major road areas miss the target. Roads in a connected area can be reached by bus without leaving that network.","{below} von {components} großen Straßengebieten verfehlen das Ziel. Ein zusammenhängendes Gebiet ist mit dem Bus erreichbar, ohne das Netz zu verlassen.","{below} из {components} крупных дорожных зон не достигают цели. Связную зону можно объехать на автобусе, не покидая сеть.","주요 도로 권역 {components}개 중 {below}개가 목표에 미달합니다. 연결된 권역은 네트워크를 벗어나지 않고 버스로 이동할 수 있는 지역입니다.","主要道路エリア {components} 件のうち {below} 件が目標未達です。連結エリアはネットワークを離れずにバスで移動できる範囲です。","{below} de {components} grandes áreas viárias ficam abaixo da meta. Uma área conectada pode ser percorrida de ônibus sem sair da rede."],
    fleetExplanation: ["高峰需求约 {count} 辆车。这是按行车时间和班次估算的需求，实际派车由游戏处理。","尖峰需求約 {count} 輛。這是依行車時間與班次估算的需求，實際派車由遊戲處理。","Estimated peak demand is {count} buses, based on travel time and proposed frequency. The game handles dispatch.","Geschätzter Spitzenbedarf: {count} Busse, basierend auf Fahrzeit und geplanter Taktung. Der Einsatz obliegt dem Spiel.","Оценка пикового спроса — {count} автобусов, исходя из времени в пути и предлагаемого интервала. Выпуск выполняет игра.","예상 피크 수요는 {count}대입니다. 이동 시간과 제안 배차 간격을 기준으로 하며 배차는 게임이 처리합니다.","ピーク需要は約 {count} 台です。走行時間と提案頻度に基づく推定で、配車はゲームが処理します。","A demanda de pico estimada é {count} ônibus, com base no tempo de viagem e na frequência proposta. O jogo cuida do despacho."],
    remove: ["移除生成线路","移除已產生路線","Remove generated routes","Generierte Routen entfernen","Удалить сгенерированные маршруты","생성된 노선 제거","生成路線を削除","Remover rotas geradas"],
    confirmRemove: ["确认移除","確認移除","Confirm removal","Entfernung bestätigen","Подтвердить удаление","제거 확인","削除を確認","Confirmar remoção"],
    keepRoutes: ["保留线路","保留路線","Keep routes","Routen behalten","Оставить маршруты","노선 유지","路線を維持","Manter rotas"],
    removeDescription: ["只删除本模组生成且未受保护的线路，公交站会保留。","只刪除本模組建立且未受保護的路線，公車站會保留。","Only lines generated by this mod that are not protected are removed. Bus stops stay on the map.","Nur ungeschützte Linien dieses Mods werden entfernt. Die Bushaltestellen bleiben auf der Karte.","Удаляются только незащищённые линии, созданные этим модом. Автобусные остановки остаются на карте.","이 모드가 생성한 노선 중 보호되지 않은 노선만 삭제합니다. 버스 정류장은 지도에 남습니다.","この MOD が作成した路線のうち、保護されていないものだけを削除します。バス停は地図に残ります。","Remove apenas as linhas não protegidas que este mod criou. Os pontos de ônibus permanecem no mapa."],
    clearStops: ["删除全市路边公交站","刪除全市路邊公車站","Delete all roadside bus stops","Alle Bushaltestellen am Straßenrand löschen","Удалить все уличные автобусные остановки","시 전체 도로변 버스 정류장 삭제","街全体の路上バス停を削除","Excluir todos os pontos de ônibus nas vias"],
    confirmClearStops: ["确认删除公交站","確認刪除公車站","Confirm deletion of roadside bus stops","Löschen der Bushaltestellen bestätigen","Подтвердить удаление уличных автобусных остановок","도로변 버스 정류장 삭제 확인","路上バス停の削除を確定","Confirmar exclusão dos pontos de ônibus"],
    clearStopsDescription: ["永久删除全市路边公交站，包括手动放置的站点。现有线路可能失去停靠点。总站、车库和站内站点会保留。","永久刪除全市路邊公車站，包括手動設置的站點。現有路線可能失去停靠點。客運站、車庫及站內停靠點會保留。","Permanently deletes roadside bus stops, including manually placed stops. Existing lines may lose stops. Terminals, depots and stops inside stations are preserved.","Löscht Bushaltestellen am Straßenrand endgültig, auch wenn sie manuell gesetzt wurden. Bestehende Linien können Halte verlieren. Terminals, Depots und Haltestellen innerhalb von Stationen bleiben erhalten.","Безвозвратно удаляет уличные автобусные остановки, в том числе установленные вручную. Действующие линии могут потерять остановки. Терминалы, депо и остановки внутри станций сохраняются.","직접 설치한 곳까지 포함해 도로변 버스 정류장을 영구 삭제합니다. 기존 노선이 정차할 곳을 잃을 수 있습니다. 터미널, 버스 차고지, 역 안의 정류장은 유지됩니다.","手動で設置したものも含め、路上のバス停を完全に削除します。既存路線が停車先を失う場合があります。ターミナル、車庫、駅構内の停留所は残ります。","Exclui permanentemente os pontos de ônibus nas vias, inclusive os instalados manualmente. Linhas existentes podem perder paradas. Terminais, garagens e pontos dentro de estações são preservados."],
    stopsRemovedResult: ["已提交删除 {count} 个路边公交站。","已提交刪除 {count} 個路邊公車站。","{count} roadside bus stops marked for removal.","{count} Bushaltestellen am Straßenrand zum Löschen markiert.","К удалению отмечено уличных автобусных остановок: {count}.","도로변 버스 정류장 {count}곳을 삭제 대상으로 지정했습니다.","路上バス停 {count} か所を削除対象にしました。","{count} pontos de ônibus nas vias foram marcados para exclusão."],
    cancel: ["取消","取消","Cancel","Abbrechen","Отмена","취소","キャンセル","Cancelar"],
    requestedResult: ["指定 {count} 条，通过审核并启用 {active} 条。","指定 {count} 條，通過審核並啟用 {active} 條。","{active} of {count} requested routes activated after verification.","{active} von {count} angeforderten Routen nach Prüfung aktiviert.","После проверки активировано {active} из {count} запрошенных маршрутов.","요청한 {count}개 중 {active}개 노선이 검증 후 활성화되었습니다.","指定 {count} 件のうち {active} 件が検証後に有効化されました。","{active} de {count} rotas solicitadas ativadas após verificação."],
    applySettingsHint: ["设置保存后，在下一次手动规划时生效。","設定儲存後，在下一次手動規劃時生效。","Saved settings apply to the next manual plan.","Gespeicherte Einstellungen gelten für den nächsten manuellen Plan.","Сохранённые настройки применятся к следующему ручному плану.","저장한 설정은 다음 수동 계획에 적용됩니다.","保存した設定は次回の手動計画で適用されます。","As configurações salvas valem para o próximo plano manual."],
    preferenceApplied: ["设置已保存，下次规划生效。","設定已儲存，下次規劃生效。","Saved for the next plan.","Für den nächsten Plan gespeichert.","Сохранено для следующего плана.","다음 계획을 위해 저장되었습니다.","次回の計画に向けて保存しました。","Salvo para o próximo plano."],
    preferenceFailed: ["设置未保存。","設定未儲存。","The setting could not be saved.","Die Einstellung konnte nicht gespeichert werden.","Не удалось сохранить настройку.","설정을 저장하지 못했습니다.","設定を保存できませんでした。","Não foi possível salvar a configuração."],
    resetPlanningOptions: ["恢复全局参数","還原全域設定","Restore global settings","Globale Einstellungen wiederherstellen","Восстановить глобальные настройки","전역 설정 복원","全体設定に戻す","Restaurar configurações globais"],
    tripPriorities: ["出行优先级","出行優先順序","Trip priorities","Fahrtprioritäten","Приоритеты поездок","통행 우선순위","トリップ優先度","Prioridades de viagem"],
    workTrips: ["上班","上班","Work","Arbeit","Работа","출근","通勤","Trabalho"],
    schoolTrips: ["上学","上學","School","Schule","Школа","등교","通学","Escola"],
    shoppingTrips: ["购物","購物","Shopping","Einkaufen","Покупки","쇼핑","買い物","Compras"],
    leisureTrips: ["休闲与观光","休閒與觀光","Leisure and sightseeing","Freizeit und Sightseeing","Отдых и осмотр","여가 및 관광","レジャー・観光","Lazer e turismo"],
    homeTrips: ["回家","回家","Going home","Heimweg","Домой","귀가","帰宅","Para casa"],
    lower: ["次要","次要","Lower","Niedriger","Ниже","낮음","低","Menor"],
    normal: ["普通","一般","Normal","Normal","Обычный","보통","標準","Normal"],
    higher: ["优先","優先","Higher","Höher","Выше","높음","高","Maior"],
    excludedSetting: ["已排除","已排除","Excluded","Ausgeschlossen","Исключено","제외됨","除外","Excluída"],
    customSetting: ["自定义","自訂","Custom","Benutzerdefiniert","Другое","사용자 지정","カスタム","Personalizado"],
    advancedSettings: ["高级设置","進階設定","Advanced settings","Erweiterte Einstellungen","Расширенные настройки","고급 설정","詳細設定","Configurações avançadas"],
    precisePriorities: ["精确调整出行权重","精確調整出行權重","Fine-tune trip weights","Fahrtgewichtung feinjustieren","Точная настройка весов","통행 가중치 미세 조정","トリップ重みを微調整","Ajustar pesos das viagens"],
    shortWalk: ["短距离","短距離","Short","Kurz","Коротко","짧게","短め","Curto"],
    normalWalk: ["适中","適中","Moderate","Mittel","Средне","보통","標準","Moderado"],
    longWalk: ["长距离","長距離","Long","Lang","Долго","길게","長め","Longo"],
    distanceMeters: ["沿步行路网最多 {count} 米","沿步行路網最多 {count} 公尺","Up to {count} m on walking paths","Bis zu {count} m auf Fußwegen","До {count} м по пешеходным путям","도보 경로 기준 최대 {count} m","歩行経路で最大 {count} m","Até {count} m a pé"],
    allowTransfer: ["允许一次换乘","允許一次轉乘","Allow one transfer","Ein Umstieg erlaubt","Одна пересадка","환승 1회 허용","1回乗換を許可","Uma transferência"],
    allowTransferHint: ["开启时可用两条线路覆盖一趟出行。","開啟時可用兩條路線涵蓋一趟出行。","Two routes can serve a single trip when this is on.","Wenn aktiviert, können zwei Routen eine Fahrt bedienen.","При включении две линии могут обслужить одну поездку.","켜면 두 노선이 한 통행을 제공할 수 있습니다.","有効にすると、2 路線を乗り継いで 1 件の移動に対応できます。","Quando ativado, duas rotas podem atender uma mesma viagem."],
    closerStops: ["较密","較密","Closer","Näher","Ближе","가깝게","密","Mais próximas"],
    balancedStops: ["适中","適中","Moderate","Mittel","Средне","보통","標準","Moderado"],
    fartherStops: ["较疏","較疏","Farther apart","Weiter entfernt","Дальше","멀게","疎","Mais distantes"],
    estimatesFirst: ["偏重通勤估算","偏重通勤估算","Favor estimates","Schätzungen bevorzugen","Приоритет оценок","추정 우선","推定を優先","Favorecer estimativas"],
    mixedDemand: ["两者兼顾","兩者兼顧","Balance both","Beides ausgleichen","Баланс обоих","둘 다 균형","両方を均衡","Equilibrar ambos"],
    observationsFirst: ["偏重实测出行","偏重實測出行","Favor observations","Beobachtungen bevorzugen","Приоритет наблюдений","관찰 우선","観測を優先","Favorecer observações"],
    enabled: ["开","開","On","Ein","Вкл.","켜짐","オン","Ligado"],
    disabled: ["关","關","Off","Aus","Выкл.","꺼짐","オフ","Desligado"],
    JobWeight: ["通勤估算权重","通勤估算權重","Work commute priority","Priorität für Arbeitswege","Приоритетная работа","업무 우선순위","作業の通勤優先","Prioridade de deslocamento do trabalho"],
    SchoolWeight: ["上学估算权重","上學估算權重","School commute priority","Priorität der Schule","Школьный приоритет","학교는 우선권","学校の通勤優先順位","Prioridade de viagem escolar"],
    ObservedShare: ["实测需求比重（%）","實測需求比重（%）","Observed demand share (%)","Beobachteter Nachfrageanteil (%)","Наблюдаемая доля спроса (%)","관측된 수요 공유 (%)","観察された要求の共有(%)","Percentagem de demanda observada (%)"],
    StopSpacingMeters: ["基准站距（米）","基準站距（公尺）","Base stop spacing (m)","Abstand des Basisanschlags (m)","Расстояние остановки базы (м)","기준 정류장 간격 (m)","基礎停止間隔(m)","Espaçamento de parada da base (m)"],
    SpacingSpread: ["站距拉伸幅度","站距拉伸幅度","Spacing spread","Spread für Spaziergänge","Распределение пространства","정류장 간격 조정 폭","間隔の広がり","Espaçamento espalhado"],
    StopReachMeters: ["到站步行距离（米）","到站步行距離（公尺）","Walk to stops (m)","Gehe zu Haltestellen (m)","Прогулка до остановок (м)","멈춤 (m)","下車徒歩(m)","Caminhe para parar (m)"],
    TransferSnapMeters: ["换乘站台共用距离（米）","共用停靠站的距離（公尺）","Shared stop range (m)","Geteilter Stoppbereich (m)","Общий диапазон остановок (м)","공유 스톱 범위 (m)","共有停止範囲(m)","Intervalo de parada compartilhado (m)"],
    TransferWalkMeters: ["换乘步行距离（米）","轉乘步行距離（公尺）","Transfer walk (m)","Transfers (m)","Трансферная прогулка (м)","이동 도보 (m)","移動ウォーク(m)","Transfira a caminhada (m)"],
    MinStopsPerLine: ["单线最少站点","單線最少站點","Minimum stops per route","Mindeststopps pro Strecke","Минимальные остановки по маршруту","노선당 최소 정차 횟수","経路ごとの最小停止","Paradas mínimas por rota."],
    MaxStopsPerLine: ["单线最多站点","單線最多站點","Maximum stops per route","Höchstzahl der Halte pro Linie","Максимальная остановка по маршруту","노선당 최대 정차 횟수","路線ごとの最大停車回数","Paradas máximas por rota."],
    MaxBackboneLines: ["每批干线数","每批幹線數","Trunks per batch","Hauptlinien pro Suchrunde","Магистральных линий за поиск","배치 당 트렁크","バッチごとのトランク","Linhas troncais por rodada de busca"],
    MaxFeederLines: ["每批支线数","每批支線數","Feeders per batch","Zubringerlinien pro Suchrunde","Подвозящих линий за поиск","배치 당 지류","バッチごとのフィーダー","Linhas alimentadoras por rodada de busca"],
    MaxExpressLines: ["每批快线数","每批快線數","Express routes per batch","Expresslinien pro Suchrunde","Экспресс-линий за поиск","배치 당 급행 노선","バッチごとのエクスプレスルート","Linhas expressas por rodada de busca"],
    BuildFeederLines: ["生成支线","生成支線","Build feeder routes","Förderrouten erstellen","Построить фидерные маршруты","지선 만들기","フィーダールートの構築","Construa rotas de alimentação."],
    ConnectTransitHubs: ["接驳其他交通枢纽","接駁其他交通樞紐","Connect transit hubs","Verbindern Sie Transit-Hubs","Связать транспортные узлы","교통 거점 연결","トランジットハブを接続","Conectar cubos de trânsito."],
    MaxDetourRatio: ["最大绕行倍数","最大繞行倍數","Maximum detour ratio","Maximales Umleitungsverhältnis","Максимальное отношение объезда","최대 우회 비율","許容する迂回の上限","Razão máxima de desvio"],
    MaxRouteOverlap: ["线路重叠上限","路線重疊上限","Route overlap limit","Route Überschneidungsgrenze","Предел совпадения маршрутов","루트 오버랩 제한","ルートオーバーラップ限界","Limite de sobreposição da rota."],
    TicketPrice: ["票价","票價","Fare","Fahrpreis","Тариф","운임","運賃","Preço da tarifa"],
    TimeOfDayFleet: ["分昼夜配车","分晝夜配車","Day and night service","Tages- und Nachtservice","Дневная и ночная служба","일과 밤 서비스","昼と夜のサービス","Serviço de dia e noite"],
    EnableFeedback: ["根据运营状况调度","根據營運狀況排程","Service feedback","Betrieb ans Fahrgastaufkommen anpassen","Отзывы об услугах","서비스 피드백","サービスフィードバック","Retorno do serviço"],
    TargetWaitFactor: ["目标候车时间系数","目標候車時間係數","Target wait factor","Zielwartefaktor","Целевой фактор ожидания","목표 대기 시간 비율","目標待ち時間の割合","Meta de tempo de espera"],
    saveDraft: ["保存参数","儲存設定","Save settings","Speichern","Сохранить","저장","保存","Salvar"],
    discardDraft: ["放弃改动","放棄改動","Discard","Verwerfen","Отменить","변경 취소","変更を破棄","Descartar"],
    unsaved: ["{count} 项待保存。保存将清空旧预览，现有线路保持不变。","{count} 項待儲存。儲存將清空舊預覽，現有路線保持不變。","{count} pending. Saving clears the preview and keeps existing routes.","{count} Änderungen offen. Speichern löscht die Vorschau, bestehende Linien bleiben.","Несохранённых изменений: {count}. Сохранение очистит предпросмотр и оставит действующие линии.","저장하지 않은 변경 {count}건이 있습니다. 저장하면 미리보기를 지우고 기존 노선은 유지합니다.","未保存の変更が {count} 件あります。保存するとプレビューが消え、既存路線は残ります。","{count} alterações pendentes. Salvar limpa a prévia e mantém as linhas existentes."],
    draftHint: ["参数仅保存到本城，恢复时沿用游戏选项中的全局设置。保存后请重新计算。","這些設定只存到目前的城市。還原後會沿用遊戲中的共用設定。儲存後請重新計算預覽。","Save for this city only. Reset restores the global game settings. Recalculate after saving.","Speichern Sie nur für diese Stadt. Zurücksetzen wiederherstellt die globalen Spieleinstellungen. Recalculate nach dem Speichern.","Сохраните только для этого города. Перезагрузка восстанавливает глобальные настройки игры. Пересчитайте после сохранения.","이 도시에만 저장하십시오. 재설정은 글로벌 게임 설정을 복원합니다. 저장 후 다시 계산합니다.","この都市だけを保存します。リセットは、グローバルゲームの設定を復元します。保存後に再計算します。","Restabeleça as configurações globais do jogo, recalcule depois de salvar."],
    exact: ["精确值","精確值","Exact values","Genaue Werte","Точные значения","세부 수치","正確な値","Valores exatos."],
    planPending: ["规划设置有未保存改动","規劃設定有未儲存改動","Unsaved planning settings","Unbefriedigte Planungseinstellungen","Несохраненные настройки планирования","저장되지 않은 계획 설정","未保存の計画設定","Configurações de planejamento não salvas"],
    previewScope: ["本批线路","本批路線","Selection","Auswahl","Выбор","- 연혁","セレクション","Selecção"],
    comparison: ["全市公交对比","全市公車對比","City bus comparison","Stadtbusvergleich","Сравнение автобусов города","시 전체 버스망 비교","市バス比較","Comparação de ônibus da cidade."],
    oldNet: ["现有","現有","Current","Aktuelles","текущий","현재 위치","現在の位置:","Atual"],
    newNet: ["调整后","調整後","After","Nach oben","После","변경 후","変更後","Depois."],
    transferChange: ["直达改换乘 {nowTransfer} 趟 · 换乘改直达 {nowDirect} 趟","直達改換乘 {nowTransfer} 趟 · 換乘改直達 {nowDirect} 趟","{nowTransfer} now need a transfer · {nowDirect} gain direct service","{nowTransfer} benötigen nun einen Transfer · {nowDirect} direkter Service","{nowTransfer} теперь нужна передача · {nowDirect} получить прямое обслуживание","{nowTransfer} 지금 이동이 필요 · {nowDirect} 이익 직접 서비스","{nowTransfer} 転送が必要です · {nowDirect} ゲインダイレクトサービス","{nowTransfer} agora precisa de uma transferência · {nowDirect} ganhar serviço direto"],
    delta: ["新增 {gained} 趟  ·  失去 {lost} 趟","新增 {gained} 趟  ·  失去 {lost} 趟","Gain {gained} trips  ·  Lose {lost} trips","{gained} Fahrten gewonnen · {lost} Fahrten verloren","Добавлено поездок: {gained} · Потеряно: {lost}","추가 통행 {gained}건 · 제외 통행 {lost}건","追加 {gained} 件 · 減少 {lost} 件","Ganha {gained} viagens · Perde {lost} viagens"],
    baseline: ["已计入 {baselineLines} 条现有公交，调整后保留 {retainedLines} 条，另有 {baselineSkipped} 条停运或无法评估。","已計入 {baselineLines} 條現有公車，調整後保留 {retainedLines} 條，另有 {baselineSkipped} 條停運或無法評估。","{baselineLines} existing routes assessed, {retainedLines} retained. {baselineSkipped} inactive or unassessed.","{baselineLines} bereits geprüfte Strecken, {retainedLines} beibehalten. {baselineSkipped} inaktiv oder nicht bewertet.","{baselineLines} существующие маршруты оценены, {retainedLines} сохранены. {baselineSkipped} неактивные или неоцененные.","{baselineLines} 기존의 루트 평가, {retainedLines} 유지. {baselineSkipped} 비활성 또는 분해.","{baselineLines} 評価される既存のルート, {retainedLines} 保持. {baselineSkipped} インアクティブまたは未評価.","{baselineLines} rotas existentes avaliadas, {retainedLines} retidas, {baselineSkipped} inativas ou não avaliadas."],
    duplicated: ["{duplicated} 条与保留线路相似，可在列表核对。","{duplicated} 條與保留路線相似，可在列表核對。","{duplicated} may duplicate retained routes. Check the list.","{duplicated} kann gespeicherte Routen duplizieren.","{duplicated} может дублировать сохраненные маршруты.","{duplicated}는 고정된 노선을 복제할 수 있습니다. 목록을 확인하십시오.","{duplicated} は、保持されたルートを複製することができます。リストを確認してください。","{duplicated} pode duplicar rotas retidas."],
    duplicate: ["可能重复","可能重複","Possible overlap","Mögliche Überlappung","Возможное дублирование","노선 중복 가능성","考えられるオーバーラップ","Possível sobreposição."],
    contribution: ["移除此线预计少覆盖 {unique} 趟，综合覆盖下降 {weighted} 个百分点。","移除此線預計少涵蓋 {unique} 趟，綜合涵蓋下降 {weighted} 個百分點。","Removing this line loses {unique} trips and {weighted} weighted percentage points.","Ohne diese Linie gehen voraussichtlich {unique} Fahrten und {weighted} gewichtete Prozentpunkte verloren.","Без этой линии сеть потеряет {unique} поездок и {weighted} процентных пункта взвешенного охвата.","이 노선을 제외하면 예상 통행 {unique}건이 줄고 가중 서비스 범위가 {weighted}%p 낮아집니다.","この路線を外すと、対応できる移動が推計 {unique} 件減り、重み付きカバー率が {weighted} ポイント下がります。","Sem esta linha, a rede deixaria de atender {unique} viagens e perderia {weighted} pontos percentuais de cobertura ponderada."],
    contributionsHint: ["独有趟数按移除该线后损失的出行计算，含依赖该线的换乘。","獨有趟數按移除該線後損失的出行計算，含依賴該線的換乘。","Unique trips include transfers that depend on this line. Counts may overlap.","Dazu zählen Umstiege, die auf diese Linie angewiesen sind. Die Werte mehrerer Linien können sich überschneiden.","Учитываются пересадки, для которых нужна эта линия. Показатели разных линий могут пересекаться.","이 노선이 필요한 환승도 포함합니다. 여러 노선의 집계에 같은 통행이 포함될 수 있습니다.","この路線を使う乗り継ぎも含まれます。複数の路線で同じ移動が数えられることがあります。","Inclui baldeações que dependem desta linha. A mesma viagem pode entrar na contagem de mais de uma linha."],
    existingRoutes: ["现有公交","現有公車","Existing buses","Vorhandene Busse","Существующие автобусы","관광버스","既存のバス","Ônibus existentes"],
    existingMapHint: ["紫色为现有公交站序连线，仅示意停靠顺序。","紫色為現有公車站序連線，僅示意停靠順序。","Purple connects existing stops in order. It does not trace driven paths.","Die violette Linie verbindet vorhandene Haltestellen in ihrer Reihenfolge. Der tatsächliche Fahrweg kann davon abweichen.","Фиолетовая линия соединяет существующие остановки в порядке их прохождения. Реальный путь автобуса может отличаться.","보라색 선은 기존 정류장을 정차 순서대로 연결합니다. 버스가 실제로 다니는 경로와는 다를 수 있습니다.","紫色の線は既存の停留所を停車順につないでいます。実際の走行経路とは異なる場合があります。","A linha roxa liga os pontos existentes na ordem de parada. O caminho mostrado pode diferir do trajeto dos ônibus."],
    destinations: ["目的地","目的地","Destinations","Reiseziele","Пункты назначения","목적지","目的地","Destinos"],
    estimated: ["通勤估算","通勤估算","Estimates","Schätzungen","Оценки","추정 통행","推定した移動","Estimativas"],
    pointCounts: ["此处起点  ·  已覆盖 {served}  ·  未覆盖 {missed}","此處起點  ·  已涵蓋 {served}  ·  未涵蓋 {missed}","Origins here  ·  Served {served}  ·  Missed {missed}","Herkunft hier · Served {served} · Missed {missed}","Происхождение здесь · Служил {served} · Пропал {missed}","여기에서 기원 · 봉사 {served} · 미쳤다 {missed}","出典はこちら・編曲 {served}・ミズド {missed}","Origens aqui Servido {served} Perdido {missed}"],
    routeSearch: ["搜索线路编号、站点或道路","搜尋路線編號、停靠站或道路","Search by line number, stop or street","Nach Liniennummer, Haltestelle oder Straße suchen","Поиск по номеру линии, остановке или улице","노선 번호, 정류장 또는 도로 검색","路線番号、停留所、道路名で検索","Buscar por número da linha, ponto ou rua"],
    noMatches: ["没有匹配线路","沒有匹配路線","No matching routes","Keine passenden Routen","Нет подходящих маршрутов","매칭 경로 없음","マッチングルートなし","Não há rotas iguais."],
    alter: ["编辑站序","編輯站序","Edit stops","Haltestellenfolge bearbeiten","Редактировать останавливается","정차 순서 편집","編集停止","Editar paradas"],
    skip: ["跳过","跳過","Skip","Skip user information","Скип.","건너뛰기","スキップ","Pular"],
    up: ["上移","上移","Up","Nach oben","Вверх","위로","上へ","Para cima"],
    down: ["下移","下移","Down","Nach unten","Вниз","아래로","下へ","Para baixo"],
    revert: ["撤销一步","撤銷一步","Undo","Unzulänglich","Отменить действие","되돌리기","アンドー","Desfazer"],
    recompute: ["更新此线预览","更新此線預覽","Update route preview","Routenvorschau aktualisieren","Обновить предпросмотр линии","업데이트 경로 미리보기","ルートプレビューの更新","Atualizar previsão de rota"],
    original: ["恢复原站序","恢復原站序","Restore stops","Haltestellen wiederherstellen","Восстановить остановки","정류장 복원","停留所を復元","Restaurar paradas"],
    pendingEdit: ["正在编辑候选 {id}。请先更新预览或取消本次改动。","正在編輯候選 {id}。請先更新預覽或取消本次改動。","Editing candidate {id}. Update the preview or cancel the edit.","Linienvorschlag {id} wird bearbeitet. Vorschau aktualisieren oder die Änderung verwerfen.","Редактируется вариант {id}. Обновите предпросмотр или отмените правку.","후보 {id}번 노선을 편집 중입니다. 미리보기를 갱신하거나 편집을 취소하세요.","候補 {id} を編集中です。プレビューを更新するか、編集を取り消してください。","Editando a linha candidata {id}. Atualize a prévia ou cancele a edição."],
    editingHint: ["普通线路至少保留 3 站。地图显示上次路径，更新后按新站序寻路。","普通路線至少保留 3 站。地圖顯示上次路徑，更新後按新站序尋路。","Keep at least three stops. Update to recalculate the path shown on the map.","Mindestens drei verschiedene Haltestellen beibehalten. Beim Anwenden wird der Fahrweg auf der Karte neu berechnet.","Держите по крайней мере три остановки. Обновите, чтобы пересчитать путь, показанный на карте.","서로 다른 정류장을 세 곳 이상 남기세요. 변경을 적용하면 지도에 표시되는 경로를 다시 계산합니다.","異なる停留所を 3 か所以上残します。変更を適用すると地図の経路を再計算します。","Mantenha pelo menos três paradas, atualização para calcular o caminho mostrado no mapa."],
    readOnlyStop: ["保留首站的固定枢纽，整条线至少保留两个不同站点。应用后重新计算路径。","保留首站的固定轉運站，整條路線至少保留兩個不同站點。套用後會重新計算路徑。","Keep the fixed hub first and at least two distinct stops. Apply changes to recalculate the path.","Der feste Verkehrsknoten muss zuerst stehen. Lassen Sie mindestens zwei verschiedene Haltestellen bestehen. Nach dem Speichern wird der Fahrweg neu berechnet.","Первым оставьте заданный транспортный узел. Сохраните не менее двух разных остановок. Примените изменения для пересчёта пути.","첫 정류장은 교통 거점이어야 하며, 거점을 포함해 서로 다른 정류장을 두 곳 이상 남기세요. 적용하면 경로를 다시 계산합니다.","固定の交通拠点を先頭に置き、異なる停留所を合計 2 か所以上残してください。変更を適用すると経路を再計算します。","Mantenha o terminal fixo como primeira parada e pelo menos dois pontos distintos no total. Aplique as mudanças para recalcular o trajeto."],
    savedRoute: ["已修改","已修改","Edited","Bearbeitet","отредактированный","편집됨","編集済み","Editado"],
    maintenance: ["自动化与维护","自動化與維護","Automation & maintenance","Automatisierung und Wartung","Автоматизация и техническое обслуживание","자동화 및 유지 보수","オートメーションとメンテナンス","Automação e manutenção"],
    automate: ["自动化","自動化","Automation","Automatisierungstechnik","автоматизация","자동 운영","オートメーション","Automatização"],
    fleetHelp: ["手动由游戏和玩家管理。基准按昼夜计划调度，自适应还会应对持续排队。锁定和手改线路不自动调车。","手動模式由遊戲或玩家配車。日夜計畫依時段安排車輛。按客流增減還會處理持續排隊。已鎖定或經玩家修改的路線不會自動配車。","Manual leaves service to the game. Day/night follows planned service. Adaptive also responds to persistent queues. Locked and edited lines are exempt.","Bei manueller Steuerung disponieren Sie und das Spiel die Busse. Der Tag-Nacht-Modus folgt dem Fahrplan. Die bedarfsgerechte Zuteilung reagiert zusätzlich auf anhaltende Warteschlangen. Gesperrte oder manuell geänderte Linien werden nicht automatisch angepasst.","В ручном режиме автобусы назначают игрок и игра. Дневной и ночной режим следует плану. Режим по спросу дополнительно учитывает постоянные очереди. Заблокированные и изменённые вручную линии автоматически не корректируются.","수동 모드에서는 게임과 플레이어가 배차합니다. 주야간 모드는 시간대별 계획을 따르고, 수요 기반 모드는 대기열이 계속 길어질 때도 배차를 조정합니다. 잠겼거나 직접 수정한 노선은 자동 배차에서 제외됩니다.","手動ではゲームとプレイヤーが配車を管理します。昼夜別モードは計画に従い、需要連動モードは待ち客が多い状態が続く場合にも配車を調整します。保護中または手動で変更した路線は自動調整の対象外です。","No modo manual, o jogo e o jogador gerenciam os ônibus. O modo diurno e noturno segue o plano. O modo adaptativo também reage a filas persistentes. Linhas bloqueadas ou editadas manualmente ficam fora do ajuste automático."],
    managedHelp: ["全局操作仅影响本模组管理的线路。","全市自動營運設定適用於本模組管理的路線。","Global controls affect only routes managed by this mod.","Globale Kontrollen betreffen nur Strecken, die von diesem Mod verwaltet werden.","Глобальный контроль затрагивает только маршруты, управляемые этим модом.","글로벌 컨트롤은 이 mod에 의해 관리되는 경로에만 영향을 미칩니다.","グローバルコントロールは、このMODによって管理されたルートのみに影響します。","Controles globais afetam somente as rotas gerenciadas por este mod."],
    autoSuggestHelp: ["两次建议至少间隔 6 个游戏小时，只有新增出行时才会重新规划。窗口打开或保留手动预览时暂停。新增线路需另行授权。","兩次建議至少間隔 6 個遊戲小時，只有新增出行時才會重新規劃。開啟面板或保留手動預覽時會暫停。新增路線須另行授權。","Waits at least 6 game hours between suggestions and replans only when new trips are recorded. Pauses while the window is open or a manual preview is kept. Building lines requires separate permission.","Zwischen zwei Vorschlägen liegen mindestens 6 Spielstunden. Neu geplant wird nur bei neuen Fahrten. Bei geöffnetem Fenster oder einer manuellen Vorschau pausiert die Planung. Das Anlegen von Linien erfordert eine eigene Freigabe.","Между предложениями проходит не менее 6 игровых часов. Новый расчёт выполняется только при новых поездках. При открытом окне или ручном предпросмотре расчёт приостановлен. Для создания линий нужно отдельное разрешение.","제안 사이에는 게임 시간으로 최소 6시간이 지나야 하며, 새 통행이 기록될 때만 다시 계획합니다. 창이 열려 있거나 수동 미리보기가 남아 있으면 일시 정지합니다. 노선을 만들려면 별도 권한이 필요합니다.","提案はゲーム内で最低 6 時間空け、新しい移動が記録されたときだけ再計画します。ウィンドウが開いている間や手動プレビューがある間は停止します。路線を作るには別の許可が必要です。","Aguarda pelo menos 6 horas de jogo entre sugestões e só recalcula quando há novas viagens registradas. Pausa com a janela aberta ou se houver uma prévia manual. Criar linhas exige autorização separada."],
    manualDraft: ["预览草稿 · 暂停自动扩网","預覽草稿 · 暫停自動擴網","Draft open · Auto expansion paused","Offener Entwurf · Autoausbau paused","Предпросмотр открыт · Авторасширение приостановлено","수동 미리보기가 열려 있어 자동 노선 추가가 일시 정지되었습니다.","ドラフトオープン・オートエクステンションパユース","Rascunho aberto: expansão automática pausada."],
    discardPreview: ["放弃预览","捨棄預覽","Discard preview","Vorschau verwerfen","Отбросить предпросмотр","미리보기 취소","プレビューを破棄","Descartar a prévia"],
    discardHint: ["放弃本次预览及选线草稿。现有线路和设置会保留。窗口关闭后，已授权的自动规划可以继续。","捨棄這次預覽及路線選取草稿。現有路線和設定會保留。關閉視窗後，已授權的自動規劃可以繼續。","Discard this preview and its route selection. Existing lines and settings stay. Authorized automatic planning can resume after you close this window.","Verwirft diese Vorschau und die aktuelle Linienauswahl. Bestehende Linien und Einstellungen bleiben erhalten. Nach dem Schließen des Fensters kann die erlaubte automatische Planung fortgesetzt werden.","Текущий предпросмотр и выбор линий будут отменены. Существующие линии и настройки сохранятся. После закрытия окна разрешённое автоматическое планирование сможет продолжиться.","현재 미리보기와 노선 선택을 취소합니다. 기존 노선과 설정은 유지됩니다. 창을 닫으면 허용한 자동 계획이 다시 진행될 수 있습니다.","今回のプレビューと路線の選択を破棄します。既存路線と設定は維持されます。ウィンドウを閉じると、許可した自動計画を再開できます。","Descarta a prévia e a seleção de linhas. As linhas existentes e as configurações serão mantidas. O planejamento automático autorizado pode continuar após fechar a janela."],
    keepPreview: ["保留预览","保留預覽","Keep preview","Behalten","Сохранить предпросмотр","유지","保持する","Manter a prévia"],
    confirmDiscard: ["确认放弃预览","確認捨棄預覽","Confirm discarding preview","Vorschau verwerfen bestätigen","Подтвердить отмену предпросмотра","미리보기 취소 확인","プレビューの破棄を確定","Confirmar descarte da prévia"],
    autoRepairHelp: ["线路持续中断时，请游戏重新计算行车和步行路线。站点位置和顺序保持不变。","路線持續中斷時，請遊戲重新計算行車和步行路線。站點位置和順序保持不變。","Retry routing and walking access after persistent failures. Stops and order are preserved.","Retry Routing und Gehweg nach anhaltenden Fehlern. Stops und Bestellung sind erhalten.","Маршрутизация и доступ к ходьбе после постоянных сбоев. Остановки и порядок сохранены.","노선 문제가 계속되면 운행 경로와 도보 접근을 다시 계산합니다. 정류장과 정차 순서는 그대로 유지합니다.","接続の問題が続くときは、走行経路と徒歩経路を再計算します。停留所や停車順は変わりません。","Tentar rotear e andar depois de falhas persistentes."],
    autoExpandHelp: ["连续两次发现同一方向有出行缺口后，每轮最多增建 1 条能补足覆盖且不重复的公交线。保留现有线路和手绘线路。","連續兩次發現同一方向有出行缺口後，每輪最多新增 1 條能補足涵蓋且不重複的公車路線。現有路線與手動建立的路線會保留。","After two consecutive findings of the same service gap, add at most one line per round that improves coverage and does not duplicate an existing route. Existing and player-built lines stay.","Wird dieselbe Versorgungslücke zweimal in Folge erkannt, wird pro Runde höchstens eine zusätzliche Buslinie gebaut. Sie muss die Abdeckung verbessern und darf keine bestehende Linie duplizieren. Bestehende und selbst erstellte Linien bleiben erhalten.","Если один и тот же пробел обнаружен дважды подряд, за один цикл добавляется не более одной линии. Она должна расширять охват и не дублировать действующие линии. Все действующие линии, включая созданные игроком, сохраняются.","같은 구간에서 서비스 공백이 두 번 연속 확인되면, 한 번에 최대 1개 노선을 추가합니다. 새 노선은 서비스 범위를 넓혀야 하고 기존 노선과 중복되면 안 됩니다. 기존 노선과 플레이어가 만든 노선은 유지됩니다.","同じ区間の不足が 2 回続けて見つかった場合、1 回につき最大 1 路線を追加します。新路線はカバー範囲を広げ、既存路線と重複しない場合に限ります。既存路線と手動で作成した路線は残ります。","Se a mesma lacuna for detectada duas vezes seguidas, cada rodada pode criar no máximo 1 linha. Ela precisa ampliar a cobertura sem duplicar outra linha. As linhas existentes e as criadas pelo jogador ficam."],
    autoSuggest: ["自动建议","自動建議","Automatic suggestions","Automatische Vorschläge","Автоматические предложения","자동 제안","自動提案","Sugestões automáticas."],
    autoRepair: ["自动修复","自動修復","Auto repair","Autoreparatur","Автоматический ремонт","자동차 수리","自動修理","Reparação automática."],
    autoExpand: ["自动扩网","自動擴網","Auto expansion","Autoerweiterung","Авторасширение","수요 공백에 노선 추가","オートエクステンション","Expansão automática."],
    deepDiagnostics: ["深度诊断","深度診斷","Deep diagnostics","Tiefdiagnostik","Глубокая диагностика","딥 진단","深い診断","Diagnósticos profundos"],
    deepDiagnosticsHelp: ["本次读档期间记录乘客寻路，可能影响性能。","本次讀檔期間記錄乘客尋路，可能影響效能。","Logs passenger pathfinding for this session. May affect performance.","Logt die Passagier-Pfadsuche für diese Sitzung. Mai beeinflussen die Leistung.","Записывает расчёт путей пассажиров в журнал до конца сеанса. Может снизить производительность.","이 세션에 대한 승객의 경로를 기록합니다. 성능에 영향을 줄 수 있습니다.","このセッションの乗客のパスファインディングをログに記録します。 パフォーマンスに影響を与える可能性があります。","Registros de passageiros para esta sessão, podem afetar o desempenho."],
    confirmEnable: ["确认启用","確認啟用","Confirm enable","Aktivierung bestätigen","Включить","활성화","有効にする","Confirmar ativação"],
    acceptEdits: ["接受当前名称和站序","接受當前名稱和站序","Accept edits","Bearbeiten akzeptieren","Принять правки","변경 사항 승인","編集を受け入れる","Aceitar edições."],
    confirmAction: ["确认执行","確認執行","Confirm","Bestätigen","Подтвердить","확인","実行する","Confirmar"],
    issuesOnly: ["只看异常","只看異常","Issues only","Nur Emissionen","Вопросы только","문제 만","課題のみ","Apenas assuntos."],
    noIssues: ["目前没有异常线路","目前沒有異常路線","No issues detected","Keine erkannten Probleme","Не выявлено никаких проблем","발견 된 문제 없음","問題は見つかりませんでした。","Nenhum problema detectado."],
    wait: ["平均候车 {minutes} 分钟","平均候車 {minutes} 分鐘","Average wait {minutes} min","Durchschnittliche Wartezeit {minutes} min","Среднее ожидание {minutes} мин.","평균 기다림 {minutes} 분","平均待機時間 {minutes} 分","Espere em média {minutes} min."],
    targetNow: ["动态目标 {count} 辆","動態目標 {count} 輛","Adaptive target {count} buses","Bedarfsgerechtes Ziel: {count} Busse","Цель по спросу: {count} автобусов","수요 기반 배차 목표 {count}대","需要に応じた目標 {count} 台","Meta adaptativa de {count} ônibus"],
    control: ["管理此线","管理此線","Manage","Verwalten","Управлять","관리","マネージング","Gerenciar"],
    hideControl: ["收起管理","收起管理","Hide controls","Steuerung ausblenden","Скрытый контроль","제어 숨기기","コントロールを隠す","Esconda os controles."],
    waitingTrend: ["候车趋势","候車趨勢","Queue trend","Entwicklung der Warteschlangen","Динамика очередей","대기 인원 추이","待ち客数の推移","Evolução da fila"],
    fault: ["异常路段 {leg}","異常路段 {leg}","Affected segment {leg}","Betroffener Streckenabschnitt {leg}","Проблемный участок {leg}","문제가 있는 구간 {leg}","問題のある区間 {leg}","Trecho com problema {leg}"],
    protectedCount: ["保留 {count} 条受保护线路","保留 {count} 條受保護路線","Keep {count} protected lines","{count} geschützte Linien bleiben erhalten","Защищённые линии, которые сохранятся: {count}","보호된 노선 {count}개 유지","保護中の {count} 路線を維持","Manter {count} linhas protegidas"],
    clearCounts: ["本次将移除 {count} 条。","本次將移除 {count} 條。","{count} lines will be removed.","{count} Linien werden entfernt.","Будет удалено линий: {count}.","노선 {count}개를 삭제합니다.","{count} 路線を削除します。","Serão removidas {count} linhas."],
    stopsCount: ["本次将删除 {count} 个路边公交站。","這次將刪除 {count} 個路邊公車站。","{count} roadside bus stops will be deleted.","{count} Bushaltestellen am Straßenrand werden gelöscht.","Будут удалены уличные автобусные остановки: {count}.","도로변 버스 정류장 {count}곳을 삭제합니다.","路上のバス停 {count} か所を削除します。","Serão excluídos {count} pontos de ônibus nas vias."],
    cleanupDetail: ["公交 {buses} 条 · 其他运输 {other} 条。其中模组管理 {managed} 条。","公車 {buses} 條 · 其他運輸 {other} 條。其中模組管理 {managed} 條。","{buses} bus and {other} other transport lines. {managed} are managed here.","Buslinien {buses} · Andere Verkehrslinien {other} · Davon vom Mod verwaltet {managed}","Автобусных линий: {buses} · Прочих: {other} · Под управлением мода: {managed}","버스 노선 {buses}개 · 기타 교통 노선 {other}개 · 모드 관리 {managed}개","バス {buses} 路線 · その他の交通 {other} 路線 · うち MOD 管理 {managed} 路線","{buses} linhas de ônibus · {other} linhas de outros meios · {managed} gerenciadas pelo mod"],
    mapDanger: ["包括锁定、手改及其他运输类型。建议先另存城市。","也包含受保護、已編輯的路線及其他運具的路線。請先將城市另存一份。","Includes protected, edited and other transport routes. Save a copy of the city first.","Auch geschützte, bearbeitete und andere Verkehrslinien sind betroffen. Legen Sie zuerst eine Kopie des Spielstands an.","Включает защищённые и изменённые линии, а также линии других видов транспорта. Сначала сохраните копию города.","보호된 노선, 수정된 노선, 다른 교통수단의 노선도 포함됩니다. 먼저 도시를 다른 파일로 저장하세요.","保護中・編集済みの路線や、ほかの交通機関の路線も対象です。先に街のセーブを複製してください。","Inclui linhas protegidas, editadas e de outros meios de transporte. Salve uma cópia da cidade primeiro."],
    fullConfirm: ["我了解全市影响","我了解這項操作對全市的影響","I understand the citywide impact","Ich verstehe die Folgen für die gesamte Stadt","Я понимаю последствия для всего города","시 전체에 미치는 영향을 확인했습니다","市全体に及ぶ影響を理解しました","Entendo o impacto em toda a cidade"],
    swapTitle: ["确认线网替换","確認路網替換","Review replacement","Netzersatz prüfen","Проверка замены сети","노선망 교체 검토","路線網の入れ替えを確認","Revisar a substituição da rede"],
    swapDetail: ["已暂时停运旧线 {swapOld} 条，新线 {swapNew} 条。新线中断 {swapBroken} 条，寻路中 {swapPending} 条。","已暫時停運舊線 {swapOld} 條，新線 {swapNew} 條。新線中斷 {swapBroken} 條，尋路中 {swapPending} 條。","{swapOld} previous lines paused. {swapNew} new lines, {swapBroken} interrupted and {swapPending} routing.","{swapOld} alte Linien pausiert. Von {swapNew} neuen Linien sind {swapBroken} unterbrochen und {swapPending} noch in der Streckenberechnung.","Прежних линий на паузе: {swapOld}. Новых линий: {swapNew}. Из них прервано: {swapBroken}, рассчитывают путь: {swapPending}.","기존 노선 {swapOld}개가 일시 정지되었습니다. 새 노선 {swapNew}개 중 {swapBroken}개는 운행이 끊겼고 {swapPending}개는 경로를 계산 중입니다.","元の {swapOld} 路線を休止しました。新しい {swapNew} 路線のうち、{swapBroken} 路線は運行が途切れ、{swapPending} 路線は経路を計算中です。","Foram suspensas {swapOld} linhas antigas. Das {swapNew} novas linhas, {swapBroken} estão interrompidas e {swapPending} ainda calculam o trajeto."],
    finishSwap: ["保留新网，移除旧线","保留新網，移除舊線","Keep new, delete previous","Neue Linien behalten, alte löschen","Оставить новые линии, удалить прежние","새 노선 유지 및 기존 노선 삭제","新しい路線を採用し、元の路線を削除","Manter as novas linhas e excluir as anteriores"],
    undoSwap: ["恢复旧网，移除新线","恢復舊網，移除新線","Restore previous, delete new","Alte Linien wiederherstellen, neue löschen","Восстановить прежние линии, удалить новые","기존 노선 복원 및 새 노선 삭제","元の路線を復元し、新しい路線を削除","Restaurar as linhas anteriores e excluir as novas"],
    swapHint: ["确认后会永久删除另一批中可移除的线路。受保护的线路会保留。","確認後會永久刪除另一批中可移除的路線。受保護的路線會保留。","Confirming permanently removes eligible lines from the other set. Protected lines are kept.","Die Bestätigung löscht die entfernbaren Linien der anderen Gruppe endgültig. Geschützte Linien bleiben bestehen.","После подтверждения подходящие линии из другого набора будут удалены навсегда. Защищённые линии сохранятся.","확정하면 선택하지 않은 쪽에서 삭제 대상인 노선을 영구 삭제합니다. 보호 중인 노선은 유지됩니다.","確定すると、採用しなかった側のうち削除対象の路線を完全に削除します。保護中の路線は残ります。","Ao confirmar, as linhas que podem ser removidas do outro conjunto serão excluídas permanentemente. As linhas protegidas serão mantidas."],
    unavailable: ["暂时无法读取，稍后再试。","暫時無法讀取，稍後再試。","Unavailable. Try again shortly.","Nicht verfügbar. Versuchen Sie es bald wieder.","Недоступно, попробуй еще раз.","사용할 수 없습니다. 다시 한번 시도해 보세요.","利用できません。もう一度お試しください。","Indisponível, tente novamente em breve."],
};
const statusCopy = {
    Cancelled: ["本次规划已取消，原有线路保留","本次規劃已取消，原有路線保留","Plan cancelled. Existing routes kept.","Planung abgebrochen. Bestehende Linien bleiben erhalten.","План отменён. Существующие маршруты сохранены.","계획이 취소되었습니다. 기존 노선은 유지됩니다.","計画をキャンセルしました。既存の路線は維持されます。","Plano cancelado. As rotas existentes foram mantidas."],
    PlanningFailed: ["计算中断，原有线路保留，请重新预览","計算中斷，原有路線保留，請重新預覽","Planning stopped. Existing lines kept. Recalculate the preview.","Planung gestoppt. Bestehende Linien bleiben. Vorschau neu berechnen.","Планирование остановлено. Маршруты сохранены. Пересчитайте предпросмотр.","계획이 중단되었습니다. 기존 노선은 유지됩니다. 미리보기를 다시 계산하세요.","計画を中断しました。既存の路線は維持されます。プレビューを再計算してください。","Planejamento interrompido. As linhas existentes foram mantidas. Recalcule a prévia."],
    Idle: ["等待规划","等待規劃","Ready to plan","Bereit zur Planung","Готово к планированию","계획 준비됨","計画の準備完了","Pronto para planejar"],
    Sampling: ["正在采样出行需求","正在取樣出行需求","Sampling travel demand","Fahrtennachfrage wird erfasst","Выборка транспортного спроса","통행 수요 표본 추출 중","交通需要をサンプリング中","Amostrando demanda de viagens"],
    Roads: ["正在读取道路","正在讀取道路","Reading roads","Straßen werden gelesen","Чтение дорог","도로 읽는 중","道路を読み込み中","Lendo vias"],
    NoDemand: ["暂无可用的出行需求","暫無可用的出行需求","No travel demand available","Keine Fahrtennachfrage verfügbar","Нет доступного транспортного спроса","사용 가능한 통행 수요 없음","利用可能な交通需要がありません","Nenhuma demanda de viagens disponível"],
    NoBusRoads: ["没有可供公交通行的道路","沒有可供公車通行的道路","No bus-capable roads found","Keine busfähigen Straßen gefunden","Дороги для автобусов не найдены","버스가 다닐 수 있는 도로 없음","バスが走行できる道路が見つかりません","Nenhuma via adequada a ônibus encontrada"],
    Corridors: ["正在分析出行起终点","正在分析出行起終點","Analyzing journey origins and destinations","Start- und Zielpunkte werden analysiert","Анализ пунктов отправления и назначения","출발지 및 도착지 분석 중","出発地と目的地を分析中","Analisando origens e destinos de viagem"],
    Backbone: ["正在规划干线","正在規劃幹線","Planning trunk routes","Hauptlinien werden geplant","Планирование магистралей","간선 노선 계획 중","幹線路線を計画中","Planejando rotas troncais"],
    Feeders: ["正在规划支线","正在規劃支線","Planning feeder routes","Zubringer werden geplant","Планирование подвозящих линий","지선 노선 계획 중","フィーダー路線を計画中","Planejando rotas alimentadoras"],
    PreparingPreview: ["正在计算线路预览和覆盖缺口","正在計算路線預覽與涵蓋缺口","Calculating route previews and coverage gaps","Routenvorschauen und Lücken werden berechnet","Расчёт предпросмотра и пробелов охвата","노선 미리보기 및 커버리지 격차 계산 중","路線プレビューとカバレッジ不足を計算中","Calculando prévias de rotas e lacunas de cobertura"],
    PreviewReady: ["预览已完成，勾选要生成的线路","預覽已完成，勾選要產生的路線","Preview ready. Select the routes to generate.","Vorschau fertig. Routen zum Erstellen wählen.","Предпросмотр готов. Выберите маршруты для создания.","미리보기 준비 완료. 생성할 노선을 선택하세요.","プレビュー完了。生成する路線を選択してください。","Prévia pronta. Selecione as rotas a gerar."],
    PreviewStale: ["道路或设置已变化，请重新计算预览","道路或設定已變更，請重新計算預覽","Roads or settings changed. Recalculate the preview.","Straßen oder Einstellungen geändert. Vorschau neu berechnen.","Дороги или настройки изменились. Пересчитайте предпросмотр.","도로 또는 설정이 변경되었습니다. 미리보기를 다시 계산하세요.","道路または設定が変更されました。プレビューを再計算してください。","Vias ou configurações mudaram. Recalcule a prévia."],
    Selecting: ["正在按出行覆盖选线","正在按出行涵蓋選線","Selecting routes by journey coverage","Routen nach Fahrtabdeckung werden gewählt","Отбор маршрутов по охвату поездок","통행 커버리지로 노선 선택 중","対応できる移動の多さをもとに路線を選択中","Selecionando rotas pela cobertura de viagens"],
    Placing: ["正在放置公交站","正在放置公車站","Placing bus stops","Bushaltestellen werden platziert","Размещение автобусных остановок","버스 정류장 배치 중","バス停を配置中","Posicionando paradas de ônibus"],
    Removing: ["正在移除生成线路","正在移除已產生路線","Removing generated routes","Generierte Routen werden entfernt","Удаление сгенерированных маршрутов","생성된 노선 제거 중","生成路線を削除中","Removendo rotas geradas"],
    RemovingStops: ["正在删除路边公交站","正在刪除路邊公車站","Removing roadside bus stops","Straßenrand-Bushaltestellen werden entfernt","Удаление придорожных остановок","노변 버스 정류장 삭제 중","路肩のバス停を削除中","Removendo paradas de ônibus na via"],
    StopsRemoved: ["路边公交站清理完成","路邊公車站清理完成","Roadside stop cleanup complete","Straßenrand-Haltestellen bereinigt","Придорожные остановки убраны","노변 정류장 정리 완료","路上のバス停の削除が完了しました。","Limpeza das paradas na via concluída"],
    Emitting: ["正在接通公交线路","正在接通公車路線","Connecting bus routes","Buslinien werden verbunden","Подключение автобусных маршрутов","버스 노선 연결 중","バス路線を接続中","Conectando rotas de ônibus"],
    Auditing: ["正在检查游戏实际行车路径","正在檢查遊戲實際行車路徑","Checking the in-game driving paths","Spiel-Fahrwege werden geprüft","Проверка игровых путей движения","게임 주행 경로 확인 중","ゲーム内の走行経路を確認中","Verificando os caminhos de condução do jogo"],
    CheckingPassengers: ["正在检查市民能否步行到站并乘车。暂停时请恢复模拟。","正在檢查市民能否步行到站並乘車。暫停時請恢復模擬。","Checking passenger access and riding paths. Resume the simulation if paused.","Fußwege zu Haltestellen und Fahrgastwege werden geprüft. Setzen Sie die Simulation fort, falls sie pausiert ist.","Проверка доступа пассажиров и путей. Снимите паузу, если нужно.","승객 접근 및 탑승 경로 확인 중. 일시정지 상태면 시뮬레이션을 재개하세요.","乗客のアクセスと乗車経路を確認中。一時停止中はシミュレーションを再開してください。","Verificando acesso e trajetos dos passageiros. Retome a simulação se estiver pausada."],
    PassengerCheckFailed: ["新方案未通过乘客寻路检查，保留原有线路","新方案未通過乘客尋路檢查，保留原有路線","Passenger path checks failed. Existing lines were kept.","Passagierpfadprüfungen fehlgeschlagen. Bestehende Linien bleiben.","Проверка пассажирских путей не пройдена. Маршруты сохранены.","승객 경로 확인 실패. 기존 노선이 유지되었습니다.","乗客経路の確認に失敗しました。既存の路線は維持されます。","A verificação de trajetos dos passageiros falhou. As linhas existentes foram mantidas."],
    DirectApplied: ["所选线路已按原站序生成","所選路線已按原站序產生","Selected routes generated with their original stop order.","Gewählte Routen mit ursprünglicher Haltestellenfolge erstellt.","Выбранные маршруты созданы с исходным порядком остановок.","선택한 노선이 원래 정류장 순서대로 생성되었습니다.","選択した路線を元の停車順で生成しました。","Rotas selecionadas geradas com sua ordem original de paradas."],
    DirectCreationFailed: ["有线路或站点无法创建，本次未替换原线网","有路線或站點無法建立，本次未替換原路網","Some lines or stops could not be created. The existing network was kept.","Einige Linien oder Haltestellen konnten nicht erstellt werden. Bestehendes Netz bleibt.","Некоторые линии или остановки не созданы. Существующая сеть сохранена.","일부 노선 또는 정류장을 생성하지 못했습니다. 기존 네트워크가 유지되었습니다.","一部の路線または停留所を作成できませんでした。既存のネットワークは維持されます。","Algumas linhas ou paradas não puderam ser criadas. A rede existente foi mantida."],
    AuditFailed: ["新方案未通过行车路径检查","新方案未通過行車路徑檢查","The proposed routes did not pass path checks.","Die vorgeschlagenen Routen bestanden die Wegprüfung nicht.","Предложенные маршруты не прошли проверку путей.","제안된 노선이 경로 확인을 통과하지 못했습니다.","提案された路線が経路確認を通過しませんでした。","As rotas propostas não passaram na verificação de caminhos."],
    CoverageFailed: ["线网覆盖不足，生成未完成","路網涵蓋不足，產生未完成","Network incomplete: insufficient coverage","Netz unvollständig: Abdeckung zu gering","Сеть неполная: недостаточный охват","네트워크 미완성: 커버리지 부족","ネットワーク未完了: カバレッジ不足","Rede incompleta: cobertura insuficiente"],
    Complete: ["已启用通过审核的线网","已啟用通過審核的路網","Verified network activated","Geprüftes Netz aktiviert","Проверенная сеть активирована","검증된 네트워크 활성화됨","検証済みネットワークを有効化しました","Rede verificada ativada"],
    LimitedNetwork: ["已启用通过审核的线路，仍有覆盖缺口或数量不足","已啟用通過審核的路線，仍有涵蓋缺口或數量不足","Verified routes activated with coverage or route-count gaps","Geprüfte Routen aktiviert, mit Lücken in Abdeckung oder Anzahl","Проверенные маршруты активированы с пробелами в охвате или количестве","검증된 노선 활성화됨, 커버리지 또는 수량 격차 있음","検証済み路線を有効化しました（カバレッジまたは件数の不足あり）","Rotas verificadas ativadas com lacunas de cobertura ou quantidade"],
    ExistingNetwork: ["已载入存档中的线网","已載入存檔中的路網","Existing network loaded","Bestehendes Netz geladen","Существующая сеть загружена","기존 네트워크 로드됨","既存のネットワークを読み込みました","Rede existente carregada"],
    TooFewSites: ["可用站位不足，保留现有线网","可用站位不足，保留現有路網","Too few suitable sites. Existing network kept.","Zu wenige geeignete Standorte. Bestehendes Netz bleibt.","Слишком мало подходящих мест. Существующая сеть сохранена.","적합한 위치가 너무 적습니다. 기존 네트워크가 유지되었습니다.","適切な設置場所が不足しています。既存のネットワークは維持されます。","Poucos locais adequados. A rede existente foi mantida."],
    MissingStopPrefab: ["找不到可用的公交站样式，保留现有线网","找不到可用的公車站樣式，保留現有路網","Bus stop asset unavailable. Existing network kept.","Bushaltestellen-Asset nicht verfügbar. Bestehendes Netz bleibt.","Нет доступного объекта автобусной остановки. Существующая сеть сохранена.","버스 정류장 애셋을 사용할 수 없습니다. 기존 네트워크가 유지되었습니다.","バス停アセットを利用できません。既存のネットワークは維持されます。","Nenhum modelo de ponto de ônibus disponível. A rede existente foi mantida."],
    TooFewConfirmedStops: ["成功放置的公交站不足，保留现有线网","成功放置的公車站不足，保留現有路網","Too few confirmed stops. Existing network kept.","Zu wenige bestätigte Haltestellen. Bestehendes Netz bleibt.","Слишком мало подтверждённых остановок. Сеть сохранена.","확인된 정류장이 너무 적습니다. 기존 네트워크가 유지되었습니다.","確認済みの停留所が不足しています。既存のネットワークは維持されます。","Poucas paradas confirmadas. A rede existente foi mantida."]
};

function Action({ children, onClick, disabled = false, tone = "secondary", ...props }) {
    return h("button", {
        ...props, type: "button", className: "dbl-action dbl-action--" + tone, disabled, onClick
    }, buttonLabel(children));
}

function buttonLabel(text) {
    return h("span", { className: "dbl-button-label" }, text);
}

function stopPropagation(event) {
    event.stopPropagation();
}

function readState(encoded, fallback) {
    try { return JSON.parse(encoded) ?? fallback; }
    catch { return fallback; }
}

function formatNumber(value) {
    return String(Number(value.toFixed(2)));
}

function NumericSetting({ option, label, disabled, send, revision, placeholder = "" }) {
    const saved = placeholder ? "" : formatNumber(option.value);
    const [draft, setDraft] = useState(saved);
    const sent = useRef(null);
    useEffect(() => {
        setDraft(saved);
        sent.current = null;
    }, [saved, revision]);

    function submit(raw) {
        const input = raw.normalize("NFKC").trim().replace(",", ".");
        const number = input === "" ? NaN : Number(input);
        if (!Number.isFinite(number)) {
            setDraft(saved);
            return;
        }
        const aligned = option.min + Math.round((number - option.min) / option.step) * option.step;
        const clamped = Math.max(option.min, Math.min(option.max, aligned));
        setDraft(formatNumber(clamped));
        if (Math.abs(clamped - option.value) > 0.0001 && clamped !== sent.current) {
            sent.current = clamped;
            send(option.key, clamped);
        }
    }

    return h("div", { className: "dbl-stepper" },
        h("button", {
            type: "button", className: "dbl-stepper-key", disabled: disabled || option.value <= option.min,
            "aria-label": label + " -", onClick: () => submit(String(option.value - option.step))
        }, buttonLabel("-")),
        h("input", {
            type: "text", inputMode: "decimal", className: "dbl-value", value: draft, placeholder, disabled, "aria-label": label,
            onChange: event => setDraft(event.currentTarget.value),
            onInput: event => setDraft(event.currentTarget.value),
            onBlur: () => submit(draft),
            onKeyDown: event => {
                event.stopPropagation();
                if (event.key === "Enter") {
                    event.preventDefault();
                    submit(event.currentTarget.value);
                    event.currentTarget.blur();
                }
            }
        }),
        h("button", {
            type: "button", className: "dbl-stepper-key", disabled: disabled || option.value >= option.max,
            "aria-label": label + " +", onClick: () => submit(String(option.value + option.step))
        }, buttonLabel("+"))
    );
}

const tripPriorities = {
    ObservedWorkWeight: "workTrips",
    ObservedSchoolWeight: "schoolTrips",
    ObservedShoppingWeight: "shoppingTrips",
    ObservedLeisureWeight: "leisureTrips",
    ObservedHomeWeight: "homeTrips"
};

const standardPriority = [[0.5, "lower"], [1, "normal"], [2, "higher"]];
const presets = {
    StopReachMeters: [[250, "shortWalk"], [400, "normalWalk"], [600, "longWalk"]],
    TransferWalkMeters: [[60, "shortWalk"], [120, "normalWalk"], [240, "longWalk"]],
    ObservedShare: [[25, "estimatesFirst"], [50, "mixedDemand"], [80, "observationsFirst"]],
    JobWeight: standardPriority,
    SchoolWeight: standardPriority
};

const automaticDistances = {
    StopSpacingMeters: 0, StopReachMeters: 0, TransferWalkMeters: 0, TransferSnapMeters: -1
};

function distanceLabel(option, text) {
    if (!option) return "–";
    if (option.value !== automaticDistances[option.key]) {
        return fill(text("metersUnit"), { v: formatNumber(option.value) });
    }
    return Number.isFinite(option.effectiveMeters)
        ? fill(text("automaticEffective"), { v: text.number(option.effectiveMeters) })
        : text("automaticDistance");
}

function Fold({ label, children }) {
    const [expanded, setExpanded] = useState(false);
    return h("section", { className: "dbl-setting-group dbl-fold" },
        h("h3", null, h("button", {
            className: "dbl-fold-toggle", type: "button", "aria-expanded": expanded,
            onClick: () => setExpanded(current => !current)
        }, buttonLabel(label))),
        expanded && children);
}

function PresetSetting({ option, choices, label, text, send, showDistance = false }) {
    const automatic = automaticDistances[option.key];
    const values = automatic === undefined ? choices : [[automatic, "automaticDistance"], ...choices];
    const custom = !values.some(([value]) => value === option.value);
    return h("div", { className: "dbl-presets", role: "group", "aria-label": label },
        values.map(([value, name]) => {
            const caption = showDistance && value !== automatic
                ? text(name) + " · " + fill(text("metersUnit"), { v: formatNumber(value) }) : text(name);
            return h("button", {
                key: value, type: "button", className: "dbl-preset",
                "aria-pressed": option.value === value,
                title: showDistance && value !== automatic && option.key !== "StopSpacingMeters"
                    ? fill(text("distanceMeters"), { count: formatNumber(value) }) : caption,
                onClick: () => send(option.key, value)
            }, buttonLabel(caption));
        }),
        custom && h("span", { className: "dbl-custom-preset" }, text(option.value === 0 ? "excludedSetting" : "customSetting")));
}

function Settings({ text, busy, edits, setEdits, metrics, state }) {
    const stored = readState(useValue(settingsBinding), []);
    const settings = stored.map(option => Object.prototype.hasOwnProperty.call(edits,option.key) ?
        {...option,value:typeof option.value==="boolean" ? Boolean(edits[option.key]) : edits[option.key]} : option);
    const [reset, setReset]=useState(false);
    const feedback = readState(useValue(settingFeedbackBinding), {});
    const localization = useLocalization();
    const byKey = new Map(settings.map(option => [option.key, option]));
    const send = (key, value) => setEdits(old=>{
        const copy={...old};
        function change(name,number){
            if(Number(stored.find(item=>item.key===name)?.value)===number) delete copy[name];
            else copy[name]=number;
        }
        change(key,value);
        if(key==="MinStopsPerLine" && value>byKey.get("MaxStopsPerLine")?.value) change("MaxStopsPerLine",value);
        if(key==="MaxStopsPerLine" && value<byKey.get("MinStopsPerLine")?.value) change("MinStopsPerLine",value);
        return copy;
    });
    const pending=Object.keys(edits);
    const actions=pending.length>0 && h("div",{className:"dbl-draft-card"},
        h("p",{className:"dbl-note"},fill(text("unsaved"),{count:pending.length})),
        h("div",{className:"dbl-inline"},
            h(Action,{tone:"primary",disabled:busy,onClick:()=>trigger(group,"setOptions",JSON.stringify(
                pending.map(key=>({key,value:edits[key]}))))},text("saveDraft")),
            h(Action,{onClick:()=>setEdits({})},text("discardDraft"))));
    const basic = ["StopReachMeters", "DirectOnly"];
    const transferAllowed = byKey.get("DirectOnly")?.value === false;
    if (transferAllowed) basic.push("TransferWalkMeters");
    const advanced = settings.filter(option =>
        !(option.key in tripPriorities) &&
        !["RequestedLines", "CoverageTarget", "DirectOnly"].includes(option.key) &&
        (option.key !== "TransferWalkMeters" || transferAllowed));

    function renderOption(option, exact = false) {
        const key = option.key;
        const isTrip = key in tripPriorities;
        const isTransfer = key === "DirectOnly";
        const label = isTrip ? text(tripPriorities[key]) : isTransfer ? text("allowTransfer") :
            localization.translate(option.label, text(key));
        const helpKey="setting"+key;
        const automatic = automaticDistances[key];
        const inMeters = automatic !== undefined;
        const description = isTrip ? null : isTransfer ? text("allowTransferHint") :
            copy[helpKey] ? fill(text(helpKey),{v:inMeters ? distanceLabel(option, text) : formatNumber(Number(option.value)),
                pct:text.number(option.value*100),distance:formatNumber(option.value)}) :
            localization.translate(option.description, "");
        const choices = isTrip ? standardPriority : presets[key];
        const checked = isTransfer ? !option.value : option.value;
        let control;
        if (typeof option.value === "boolean") {
            control = h("button", {
                type: "button", className: "dbl-switch", role: "switch",
                "aria-label": label, "aria-checked": checked,
                onClick: () => send(key, option.value ? 0 : 1)
            }, buttonLabel(checked ? text("enabled") : text("disabled")));
        } else if (choices && !exact) {
            control = h(PresetSetting, { option, choices, label, text, send, showDistance: inMeters });
        } else {
            const input = h(NumericSetting, { option, label, send,
                placeholder: inMeters && option.value === automatic ? text("automaticDistance") : "",
                revision: feedback.key == null || feedback.key === key ? feedback.revision : undefined });
            control = inMeters ? h("div", { className: "dbl-inline" }, input,
                h(Action, { disabled: option.value === automatic, onClick: () => send(key, automatic) }, text("automaticDistance"))) : input;
        }

        return h("div", { key, className: "dbl-setting-card" },
            h("div", { className: "dbl-setting-editor" }, h("h3", null, label), control),
            description && (exact || !choices && !isTransfer) &&
                h("p", { className: "dbl-setting-description" }, description));
    }

    const priorityRows = Object.keys(tripPriorities).map(key => byKey.get(key)).filter(Boolean);
    const distance=key=>distanceLabel(byKey.get(key),text);
    const missed=Math.max(0,(metrics.recorded||0)-(metrics.covered||0));
    const count=metrics.recorded||state.collectedTrips||0;
    const advice=!count?"suggestNoData":state.status==="PreviewReady"&&!metrics.token?"suggestPending":missed?(transferAllowed?"suggestZoom":"suggestTransfer"):"suggestWalk";
    function settingGroup(title,keys){
        const items=advanced.filter(option=>keys.includes(option.key));
        return items.length>0 && h("div",{className:"dbl-set-group"},h("h4",null,text(title)),
            items.map(option=>renderOption(option,option.key in automaticDistances)));
    }
    const demandKeys=["ObservedShare","JobWeight","SchoolWeight"];
    const stopKeys=["StopSpacingMeters","StopReachMeters","TransferWalkMeters","TransferSnapMeters","SpacingSpread"];
    return h("div",{className:"dbl-settings-shell"},
        h(PlannerSidebar,{text,drawer:true},
            h("section",{className:"dbl-planning-settings dbl-studio","aria-label":text("settings")},
                h("div",{className:"dbl-context"},
                    h("div",{className:"dbl-context-copy"},
                        h("strong",null,fill(text(count?"basedOn":"lowData"),{n:text.number(count)})),
                        h("span",null,fill(text(advice),{n:text.number(missed)}))),
                    advice==="suggestTransfer"&&h(Action,{onClick:()=>send("DirectOnly",0),disabled:busy},text("tryTransfer"))),
                h("div",{className:"dbl-duo"},
                    h("section",{className:"dbl-sheet"},
                        h("h3",null,text("plannerAim")),
                        h("div",{className:"dbl-path",role:"img","aria-label":text("planSubtitle")},
                            ["walkA","walkB","walkC"].map((name,i)=>h("div",{key:name,className:"dbl-path-node"},
                                h("span",null,text(name)),
                                h("div",{className:"dbl-path-track"},h("span",{className:"dbl-path-dot"})),
                                h("strong",null,i===1&&!transferAllowed?text("directTrip"):distance(i===1?"TransferWalkMeters":"StopReachMeters"))))),
                        basic.map(key=>byKey.get(key)).filter(Boolean).map(option=>renderOption(option))),
                    h("section",{className:"dbl-sheet"},
                        h("h3",null,text("tripQuestion")),
                        h("div",{className:"dbl-priorities",role:"group","aria-label":text("tripPriorities")},
                            priorityRows.map(option=>renderOption(option))))),
                h(Fold,{label:text("advancedSettings")},
                    settingGroup("sDemand",demandKeys), settingGroup("sStops",stopKeys),
                    settingGroup("sNetwork",advanced.map(o=>o.key).filter(key=>!demandKeys.includes(key)&&!stopKeys.includes(key))),
                    h(Fold,{label:text("precisePriorities")},priorityRows.map(option=>renderOption(option,true))),
                    h(Fold,{label:text("exact")},demandKeys.map(key=>byKey.get(key)).filter(Boolean).map(option=>renderOption(option,true))),
                    h("div",{className:"dbl-settings-footer"},
                        reset?h("div",{className:"dbl-inline"},
                            h(Action,{onClick:()=>setReset(false)},text("cancel")),
                            h(Action,{tone:"danger",disabled:busy,onClick:()=>{setReset(false);trigger(group,"resetPlanningOptions");}},text("resetPlanningOptions"))) :
                        h(Action,{disabled:busy,onClick:()=>setReset(true)},text("resetPlanningOptions")))))),
        h("div",{className:"dbl-apply-bar"},actions,
            (!pending.length||feedback.applied===false)&&h("p",{className:"dbl-note",role:"status"},
                text(typeof feedback.applied!=="boolean"?"planScope":feedback.applied?"preferenceApplied":"preferenceFailed"))));
}

function fill(template, values) {
    return template.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}

function Operations({ state, text, lang }) {
    const status = statusCopy[state.status]?.[lang] ?? text("loading");
    return h("div", { className: "dbl-status", "aria-live": "polite" },
        h("span", { className: state.busy ? "dbl-status-dot dbl-status-dot--busy" : "dbl-status-dot" }),
        h("span", null, status),
        state.busy && h("strong", { className: "dbl-progress-value" }, Math.round((state.progress ?? 0) * 100) + "%"));
}

function TransitMark({ large = false }) {
    return h("div", { className: large ? "dbl-emblem dbl-emblem--large" : "dbl-emblem", "aria-hidden":true },
        ["rail-a","rail-b","rail-c","stop-a","stop-b","stop-c"].map(part =>
            h("span",{ key:part, className:"dbl-symbol dbl-symbol--"+part })));
}

function ResultDetails({ state, text }) {
    if (!(state.coverageTotal > 0) && !(state.plannedVehicles > 0) && !(state.observedDemand > 0))
        return h("div", null, h("p", { className: "dbl-note" }, text("noneYet")));
    const observed = state.observedDemand ?? 0;
    const served = state.coverageObservedServed ?? 0;
    const unrouted = observed - (state.coverageObserved ?? 0);
    return h("div", { className: "dbl-result-details" },
                h("section", { className: "dbl-result-section" },
                    h("h3", { className: "dbl-detail-title" }, text("travelDetails")),
                    h("p", { className: "dbl-note" }, fill(text("observedCounts"), {
                        observed, served, unserved: observed - served })),
                    h("p", { className: "dbl-note" }, text("observedExplained")),
                    unrouted > 0 && h("p", { className: "dbl-note" }, fill(text("observedExcluded"), { unrouted })),
                    h("p", { className: "dbl-note" }, fill(text("weightedCounts"), { weighted: state.weightedCoverage ?? 0 }))),
                h("section", { className: "dbl-result-section" },
                    h("h3", { className: "dbl-detail-title" }, text("serviceDetails")),
                    h("p", { className: "dbl-note" }, state.requestedLines > 0 ? text("customCountExplanation") :
                        state.coverageTarget > 0 ? fill(text("targetExplanation"), { target: state.coverageTarget }) : text("noTarget")),
                    state.coverageTarget > 0 && state.majorComponents > 0 && h("p", { className: "dbl-note" },
                        fill(text("componentCounts"), { components: state.majorComponents, below: state.uncoveredMajorComponents })),
                    state.plannedVehicles > 0 && h("p", { className: "dbl-note" },
                        fill(text("fleetExplanation"), { count: state.plannedVehicles }))));
}

function Cleanup({ state, text }) {
    const [confirming, setConfirming] = useState(null);
    const scope=state.cleanup;
    const locked = typeof state.status !== "string" || state.busy || state.pendingSwap;
    const [ack,setAck]=useState(null);
    const count=confirming==="map" ? state.allTransportLines :
        confirming==="stops" ? state.roadsideStops : state.removableLines ?? state.lines;
    const citywide=confirming==="map"||confirming==="stops";
    const matched=scope?.kind===confirming && !!scope?.token && scope.count===count;
    const confirmationKey=JSON.stringify([confirming,count,scope?.token,state.protectedLines,state.removableLines]);
    useEffect(()=>{
        if(confirming&&!locked) trigger(group,"reviewCleanup",confirming);
    },[confirming,count,locked]);
    const acknowledged=ack===confirmationKey;
    useEffect(()=>{setAck(null);},[confirmationKey]);
    const run = action => {
        setConfirming(null);
        if (matched) trigger(group, action, scope.token);
    };
    useEffect(() => {
        if (locked) setConfirming(null);
    }, [locked]);
    return h("div", null,
        state.status === "StopsRemoved" && h("p", { className: "dbl-note", role: "status" },
            fill(text("stopsRemovedResult"), { count: state.removedStops })),
        confirming && Number.isFinite(count) && h("strong",null,fill(text(confirming==="stops"?"stopsCount":"clearCounts"),{count})),
        confirming==="lines" && state.protectedLines>0 && h("p",{className:"dbl-note"},fill(text("protectedCount"),{count:state.protectedLines})),
        confirming==="map" && matched && h("p",{className:"dbl-note"},fill(text("cleanupDetail"),
            {buses:scope.buses,other:scope.count-scope.buses,managed:scope.managed})),
        confirming==="map"&&matched&&scope.modes&&h("div",{className:"dbl-authority"},
            ...Object.keys(scope.modes).map(k=>h("span",{key:k},(text("mode"+k)==="mode"+k?k:text("mode"+k))+" · "+scope.modes[k]))),
        confirming==="map" && h("p",{className:"dbl-route-warning"},text("mapDanger")),
        citywide && h("button",{type:"button",className:"dbl-preset","aria-pressed":acknowledged,onClick:()=>setAck(acknowledged?null:confirmationKey)},
            buttonLabel((acknowledged?"✓  ":"")+text("fullConfirm"))),
        confirming === "lines" || confirming === "map"
            ? h("div", null,
                h("p", { className: "dbl-note" }, text(confirming === "map" ? "clearMapLinesDescription" : "removeDescription")),
                h("div", { className: "dbl-actions" },
                    h(Action, { tone: "danger", disabled: locked || !matched || count===0 || (citywide&&!acknowledged), onClick: () => run(confirming === "map" ? "clearMapLines" : "clearLines") },
                        text(confirming === "map" ? "confirmMapLines" : "confirmRemove")),
                    h(Action, { onClick: () => setConfirming(null) }, text("keepRoutes"))))
            : confirming === "stops"
                ? h("div", null,
                    h("p", { className: "dbl-note" }, text("clearStopsDescription")),
                    h("div", { className: "dbl-actions" },
                        h(Action, { tone: "danger", disabled: locked || !matched || !acknowledged || count===0, onClick: () => run("clearRoadsideStops") }, text("confirmClearStops")),
                        h(Action, { onClick: () => setConfirming(null) }, text("cancel"))))
                : h("div",{className:"dbl-studio dbl-danger-list"},
                    h("h3",null,text("dangerHead")),h("p",{className:"dbl-note"},text("dangerNote")),
                    [["lines","remove","dangerLines",state.removableLines??state.lines],["map","clearMapLines","dangerMap",state.allTransportLines],
                     ["stops","clearStops","dangerStops",state.roadsideStops]].map(([key,label,hint,n])=>
                        key==="lines"&&!state.lines?null:h("section",{className:"dbl-sheet",key},
                            h("strong",null,text(key==="lines"?"thisMod":"allCity")+(Number.isInteger(n)?" · "+n:"")),
                            h("p",null,text(hint)),
                            h(Action,{tone:key==="lines"?"secondary":"danger",disabled:locked,onClick:()=>setConfirming(key)},text(label)))))
    );
}

const EMPTY_PREVIEW = {};
const INITIAL_VIEW = { zoom: 1, x: 0, y: 0 };

function routeColor(id) {
    const colors = ["#77d5f2", "#ff9d83", "#d0afef", "#f3cc68", "#82df9e",
        "#e89ecd", "#8ab0fc", "#f2b27a", "#a7e369", "#67dbcc","#ff7694","#88b8ee","#ffda99","#aa91ff","#a8e8f2","#f7985c","#a4e962","#5fcab7","#ffadd6","#ece07b","#4bb7ff","#efac9f","#9da4fb"];
    return colors[(id * 7) % colors.length];
}

function MapView({ map, scenario, routeById, focus, stopFocus, text, busy, cameraX = 1, cameraZ = 0, onPick, editing, drawer, noTrips }) {
    const [density,setDensity]=useState(false);
    const [showLayers,setShowLayers]=useState(false);
    const layerButton=useRef(null);
    const layerMenu=useRef(null);
    useEffect(()=>{
        if(!showLayers)return;
        function outside(event){
            if(!layerButton.current?.contains(event.target)&&!layerMenu.current?.contains(event.target))
                setShowLayers(false);
        }
        function escape(event){
            if(event.key!=="Escape")return;
            event.stopPropagation();
            setShowLayers(false);
            layerButton.current?.focus?.();
        }
        document.addEventListener("mousedown",outside,true);
        document.addEventListener("keydown",escape,true);
        return ()=>{
            document.removeEventListener("mousedown",outside,true);
            document.removeEventListener("keydown",escape,true);
        };
    },[showLayers]);
    const painter=useRef(null),scheduled=useRef(0);
    useEffect(()=>()=>{
        if(scheduled.current)cancelAnimationFrame(scheduled.current);
        scheduled.current=0;painter.current=null;
    },[]);
    const [follow, setFollow] = useState(true);
    const [whole, setWhole] = useState(false);
    const length = Math.hypot(cameraX, cameraZ);
    const rx = follow && length > 0 ? cameraX / length : 1;
    const rz = follow && length > 0 ? cameraZ / length : 0;
    // Camera right in the ground plane. Canvas Y points down, opposite to the camera's projected up.
    const horizontal = (x, z) => x * rx + z * rz;
    const vertical = (x, z) => x * rz - z * rx;
    const root = useRef(null);
    const canvas = useRef(null);
    const drag = useRef(null);
    const [layers, setLayers] = useState({ numbers:true, stops:true, served:true, gaps:true, destinations:false, estimated:false, existingRoutes:false });
    const [inspected,setInspected]=useState(null);
    const projection=useRef(null);
    // Older map exports may supply pairs. Use the same flat world coordinates as the street layer.
    const existing=useMemo(()=>(map.existingRoutes??[]).map(line=>{
        const points=line?.points??[];
        return Array.isArray(points[0]) ? points.flat() : points;
    }).filter(path=>path.length>=4),[map]);
    const singleLine=focus!=null;
    const showExisting=existing.length>0 && layers.existingRoutes && !singleLine;
    const [view, setView] = useState(INITIAL_VIEW);
    const [unsupported, setUnsupported] = useState(false);
    const gaps=useMemo(()=>scenario.recorded>0 ? (scenario.demand??[]).filter(row=>row[3]>0)
        .sort((a,b)=>b[3]-a[3]) : [],[scenario.demand,scenario.recorded]);
    const gapIndex=view.dataset===gaps ? view.index : -1;
    const gap=gaps[gapIndex];
    // A nearby stop is a lead to inspect, never evidence that a trip can be completed.
    const nearest=useMemo(()=>{
        if(!gap || focus!=null || inspected || editing) return null;
        let result=null;
        for(const id of scenario.selected??[]){
            const stops=routeById.get(id)?.stops??[];
            for(let i=0;i<stops.length;i++){
                const distance=Math.hypot(stops[i].x-gap[0],stops[i].z-gap[1]);
                if(Number.isFinite(distance)&&(!result||distance<result.distance))
                    result={id,i,distance};
            }
        }
        return result;
    },[gap,scenario.selected,routeById,focus,inspected,editing]);
    function jumpGap(){
        setInspected(null);
        setLayers(old=>old.gaps?old:{...old,gaps:true});
        setWhole(false);
        setView({zoom:3,x:0,y:0,index:(gapIndex+1)%gaps.length,dataset:gaps});
    }
    useEffect(()=>{if(view.dataset && (!gap || !layers.gaps || editing)) setView(INITIAL_VIEW);},[gap,layers.gaps,view.dataset,editing]);
    const bounds = useMemo(() => {
        if (!map.roads?.length) return null;
        let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
        function include(x, z) {
            const u = horizontal(x,z), v = vertical(x,z);
            minX = Math.min(minX, u); maxX = Math.max(maxX, u);
            minZ = Math.min(minZ, v); maxZ = Math.max(maxZ, v);
        }
        function addPath(points) {
            for (let i=0;i+1<points.length;i+=2) include(points[i],points[i+1]);
        }
        if (!whole) {
            for (const point of scenario.extent ?? []) include(point[0],point[1]);
            for (const line of map.routes ?? []) addPath(line.points);
            if (!(maxX > minX || maxZ > minZ))
                for (const path of existing) addPath(path);
        }
        if (whole || !(maxX > minX || maxZ > minZ)) {
            for (const road of map.roads) addPath(road);
        }
        return [minX, minZ, maxX, maxZ];
    }, [map, rx, rz, whole, scenario.extent, existing]);

    useEffect(() => { setInspected(null); }, [map,focus,layers,scenario]);
    useEffect(() => { if (focus!=null) setShowLayers(false); }, [focus]);

    useEffect(() => {
        if (!bounds || !canvas.current || !root.current || unsupported) return;
        const surface = canvas.current;
        const container = root.current;
        const ctx = surface.getContext?.("2d");
        if (!ctx) {
            setUnsupported(true);
            return;
        }
        function draw() {
            const rect = container.getBoundingClientRect();
            const width = Math.round(rect.width), height = Math.round(rect.height);
            if (width < 30 || height < 30) return;
            const pixel = Math.min(2, window.devicePixelRatio || 1);
            const backingWidth = Math.round(width * pixel), backingHeight = Math.round(height * pixel);
            if (surface.width !== backingWidth) surface.width = backingWidth;
            if (surface.height !== backingHeight) surface.height = backingHeight;
            ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = "#101e2a";
            ctx.fillRect(0, 0, width, height);
            const [minX, minZ, maxX, maxZ] = bounds;
            const scale = Math.min((width - 36) / Math.max(1,maxX-minX), (height - 36) / Math.max(1,maxZ-minZ)) * view.zoom;
            const cx = gap ? horizontal(gap[0],gap[1]) : (minX + maxX) / 2;
            const cy = gap ? vertical(gap[0],gap[1]) : (minZ + maxZ) / 2;
            const x = (a,b) => width / 2 + (horizontal(a,b) - cx) * scale + view.x;
            const y = (a,b) => height / 2 + (vertical(a,b) - cy) * scale + view.y;
            projection.current={x,y,labels:[]};
            function trace(points) {
                if (points.length < 4) return;
                ctx.moveTo(x(points[0],points[1]), y(points[0],points[1]));
                for (let i = 2; i < points.length; i += 2)
                    ctx.lineTo(x(points[i],points[i+1]), y(points[i],points[i+1]));
            }

            const referenceMeters = Math.pow(10, Math.floor(Math.log10(100 / scale)));
            const targetMeters = 100 / scale / referenceMeters;
            const scaleMeters = (targetMeters >= 5 ? 5 : targetMeters >= 2 ? 2 : 1) * referenceMeters;
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            // Keep a single road path for both strokes, including curved streets.
            ctx.strokeStyle = "#162a39";
            ctx.lineWidth = Math.max(3.2,Math.min(8,view.zoom*2.1));
            ctx.beginPath();
            for (const road of map.roads) trace(road);
            ctx.stroke();
            ctx.strokeStyle = singleLine ? "#334d5c" : "#426172";
            ctx.lineWidth = Math.min(4,1.08*Math.sqrt(view.zoom));
            ctx.stroke();
            if(showExisting){
                ctx.globalAlpha=0.75;
                ctx.strokeStyle="#c8a7ff";
                ctx.lineWidth=2.4;
                if(typeof ctx.setLineDash==="function") ctx.setLineDash([6,4]);
                ctx.beginPath();
                for(const path of existing) trace(path);
                ctx.stroke();
                if(typeof ctx.setLineDash==="function") ctx.setLineDash([]);
                ctx.globalAlpha=1;
            }
            // Group only the displayed points. Coverage, gap ranking and planning use the original records.
            let demand = layers.served || layers.gaps ? scenario.demand ?? [] : [];
            const grouped = demand.length > 400 && view.zoom < 1.65 && !gap;
            if(grouped){
                const cells = new Map(), cell = density ? 8 : 11;
                for(const p of demand){
                    const px=x(p[0],p[1]),py=y(p[0],p[1]);
                    if(px<0||py<0||px>width||py>height)continue;
                    const w=(layers.served?p[2]:0)+(layers.gaps?p[3]:0);
                    if(w<=0)continue;
                    const k=Math.floor(px/cell)+":"+Math.floor(py/cell);
                    let v=cells.get(k);
                    if(!v){v=[p[0],p[1],0,0,0];cells.set(k,v);}
                    v[4]+=w;v[0]+=(p[0]-v[0])*w/v[4];v[1]+=(p[1]-v[1])*w/v[4];
                    v[2]+=p[2];v[3]+=p[3];
                }
                demand=Array.from(cells.values());
            }
            projection.current.demand=demand;
            projection.current.grouped=grouped;
            const markerScale = Math.max(0.3,Math.min(1,Math.sqrt(scale * 3)));
            const dotLimit = density ? 13 : 11;
            const tileSize = 2 * dotLimit;
            const dotTiles = new Map(), dots = [];
            for (const [u,v,covered,uncovered] of demand) {
                const served = layers.served ? covered : 0;
                const missed = layers.gaps ? uncovered : 0;
                if (!(served + missed > 0)) continue;
                const px = x(u,v), py = y(u,v);
                if (px < -dotLimit || px > width + dotLimit || py < -dotLimit || py > height + dotLimit) continue;
                const col = Math.floor(px / tileSize), row = Math.floor(py / tileSize);
                const dot = {px,py,col,row,served,missed};
                const tile = col + ":" + row;
                if (!dotTiles.has(tile)) dotTiles.set(tile, []);
                dotTiles.get(tile).push(dot);
                dots.push(dot);
            }
            ctx.globalAlpha = density || gap ? 0.9 : singleLine ? 0.64 : 0.78;
            for (const dot of dots) {
                const {px,py,col,row,served,missed} = dot;
                const total = served + missed;
                // Keep a visible minimum at city scale. Close neighbors cap a dot before it obscures them.
                let nearest = (tileSize + 4) ** 2;
                for (let i = col - 1; i <= col + 1; i++) {
                    for (let j = row - 1; j <= row + 1; j++) {
                        for (const other of dotTiles.get(i + ":" + j) ?? []) {
                            if (other === dot) continue;
                            const distance = (other.px - px) ** 2 + (other.py - py) ** 2;
                            nearest = Math.min(nearest, distance);
                        }
                    }
                }
                const size = 3 + Math.log1p(total) * (density ? 1.4 : 1.15);
                const radius = Math.max(2.9, Math.min(dotLimit, size, Math.sqrt(nearest) * 0.46));
                const mixed = served > 0 && missed > 0;
                const split = 2 * Math.PI * served / total;
                for (const [count, start, end, color] of [
                    [served, 0, split, "#70dda2"], [missed, split, 2 * Math.PI, "#ffa459"]
                ]) {
                    if (!count) continue;
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(px, py, radius, start, end);
                    if (mixed) ctx.lineTo(px,py);
                    ctx.fill();
                }
            }

            if(!singleLine) for(const [enabled,points,tone] of [[layers.estimated,map.estimatedOrigins,"#f9d76a"],
                [layers.destinations,map.destinations,"#6ad4ff"]]){
                if(!enabled || !points) continue;
                ctx.fillStyle=tone;
                for(const [u,v,count] of points) {
                    const px=x(u,v), py=y(u,v);
                    if(px<0||py<0||px>width||py>height||!(count>0)) continue;
                    const size=Math.max(2,Math.min(10,Math.sqrt(count)*markerScale+1));
                    ctx.fillRect(px-size/2,py-size/2,size,size);
                }
            }
            ctx.globalAlpha = 1;
            const ids = scenario.selected ?? [];
            const order = focus == null ? ids : [focus];
            const detailStops=focus!=null||gap||view.zoom>=1.65||demand.length<100;
            projection.current.stations=detailStops&&layers.stops;
            ctx.globalAlpha=density&&focus==null?0.30:1;
            for (const id of order) {
                const route = routeById.get(id);
                if (!route) continue;
                ctx.beginPath();
                trace(route.points);
                ctx.lineWidth = id === focus ? 9.5 : 4.4;
                ctx.strokeStyle = "#0c1825";
                ctx.stroke();
                ctx.lineWidth = id === focus ? 5.5 : 2;
                ctx.strokeStyle = routeColor(id);
                ctx.stroke();
                if (!projection.current.stations) continue;
                ctx.fillStyle = "#f9f5dd";
                for (let i = 0; i < route.stops.length; i++) {
                    const stop = route.stops[i];
                    ctx.beginPath();
                    ctx.arc(x(stop.x,stop.z), y(stop.x,stop.z), i === stopFocus && id === focus ? 6 : id === focus ? 3.6 : Math.max(1.05,1.85*markerScale), 0, 2 * Math.PI);
                    ctx.fill();
                }
            }
            // Draw small route shields only where they can be read. More appear when zooming in.
            ctx.globalAlpha=1;
            const labels=projection.current.labels;
            if(typeof ctx.fillText==="function"){
                ctx.textAlign="center";
                ctx.textBaseline="middle";
                ctx.font="bold 12px sans-serif";
                function badge(a,b,label,tone,id,stop=-1,dy=0){
                    const px=Math.round(x(a,b)),py=Math.round(y(a,b))+dy;
                    const half=Math.max(10,5+label.length*4);
                    if(px<half+2 || py<12 || px>width-half-2 || py>height-12 ||
                        labels.some(l=>Math.abs(l.px-px)<l.half+half+(focus==null?36:12) && Math.abs(l.py-py)<(focus==null?49:31))) return false;
                    labels.push({px,py,half,id,stop});
                    if(dy){
                        ctx.beginPath();ctx.moveTo(px,py-dy);ctx.lineTo(px,py);
                        ctx.lineWidth=1.3;ctx.strokeStyle=tone;ctx.stroke();
                    }
                    ctx.fillStyle="#081723";
                    ctx.fillRect(px-half-1,py-9,half*2+2,18);
                    ctx.fillRect(px-half+1,py-11,half*2-2,22);
                    ctx.fillStyle=tone;
                    ctx.fillRect(px-half+2,py-9,half*2-4,18);
                    ctx.fillRect(px-half,py-7,half*2,14);
                    ctx.fillStyle="#091d2b";
                    ctx.fillText(label,px,py+1);
                    return true;
                }
                if(focus==null&&!density&&!gap&&layers.numbers){
                    for(const id of ids){
                        const stops=routeById.get(id)?.stops??[];
                        for(const stop of stops) if(badge(stop.x,stop.z,String(id+1),routeColor(id),id)) break;
                    }
                } else if(focus!=null && layers.stops) {
                    const stops=routeById.get(focus)?.stops??[];
                    if(stops[stopFocus]) badge(stops[stopFocus].x,stops[stopFocus].z,String(stopFocus+1),"#ffcb72",focus,stopFocus);
                    const crowded=[];
                    stops.forEach((stop,i)=>{
                        if(i!==stopFocus&&!badge(stop.x,stop.z,String(i+1),"#edfafb",focus,i)) crowded.push(i);
                    });
                    for(const i of crowded){
                        const stop=stops[i];
                        if(!badge(stop.x,stop.z,String(i+1),"#edfafb",focus,i,-34))
                            badge(stop.x,stop.z,String(i+1),"#edfafb",focus,i,34);
                    }
                }
            }
            const marker=singleLine ? null : inspected ? [inspected.u,inspected.v] : gap;
            if(marker){
                const px=x(marker[0],marker[1]), py=y(marker[0],marker[1]);
                ctx.beginPath();
                ctx.arc(px,py,16,0,2*Math.PI);
                ctx.lineWidth=6; ctx.strokeStyle="#0d1927"; ctx.stroke();
                ctx.lineWidth=2.5;ctx.strokeStyle=inspected?"#ffffff":"#ffb66e";ctx.stroke();
            }
            ctx.globalAlpha=1;
            const scaleLabel = scaleMeters >= 1000 ? (scaleMeters / 1000) + " km" : scaleMeters + " m";
            const barWidth=Math.round(scaleMeters*scale);
            ctx.fillStyle="#101e2a";
            ctx.globalAlpha=0.91;
            ctx.fillRect(12,height-43,Math.max(82,barWidth+23),31);
            ctx.globalAlpha=1;
            ctx.strokeStyle="#bacfd8";
            ctx.lineWidth=1;
            ctx.beginPath();
            ctx.moveTo(22,height-26);ctx.lineTo(22,height-20);
            ctx.lineTo(22+barWidth,height-20);ctx.lineTo(22+barWidth,height-26);
            ctx.stroke();
            ctx.font="11px sans-serif";
            ctx.textAlign="left";
            ctx.textBaseline="alphabetic";
            ctx.fillStyle="#d3e2e9";
            ctx.fillText(scaleLabel,22,height-29);

        }
        // Keep a single outstanding frame while the user pans. Replacing the
        // draw closure updates its data without continually cancelling the next paint.
        painter.current=draw;
        function schedule(){
            if(scheduled.current)return;
            scheduled.current=requestAnimationFrame(()=>{
                scheduled.current=0;
                painter.current?.();
            });
        }
        schedule();
        window.addEventListener("resize",schedule);
        return ()=>{painter.current=null;window.removeEventListener("resize",schedule);};
    }, [map, scenario, bounds, routeById, view, layers, focus, stopFocus, unsupported,inspected,drawer,gap,!!nearest,density,showLayers]);

    function pick(event) {
        if(!projection.current || busy) return;
        const {x,y}=projection.current;
        const rect=canvas.current.getBoundingClientRect();
        const px=event.clientX-rect.left, py=event.clientY-rect.top;
        if(!editing){
            const hit=projection.current.labels.find(l=>Math.abs(px-l.px)<=l.half&&Math.abs(py-l.py)<=10);
            if(hit){onPick(hit.id,hit.stop);return;}
        }
        let best=100;
        let match=null;
        function consider(sx,sy,hit,penalty=0){
            const dist=(px-sx)**2+(py-sy)**2+penalty;
            if(dist<best){best=dist;match=hit;}
        }
        if(!editing){
            for(const id of focus==null ? scenario.selected??[] : [focus]){
                const route=routeById.get(id);
                if(!route) continue;
                const points=route.points;
                for(let i=2;i<points.length;i+=2){
                    const ax=x(points[i-2],points[i-1]),ay=y(points[i-2],points[i-1]);
                    const dx=x(points[i],points[i+1])-ax,dy=y(points[i],points[i+1])-ay;
                    const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
                    consider(ax+t*dx,ay+t*dy,{id,stop:-1},12);
                }
                if(projection.current.stations) route.stops.forEach((stop,index)=>
                    consider(x(stop.x,stop.z),y(stop.x,stop.z),{id,stop:index}));
            }
        }
        for(const [u,v,served,missed] of projection.current.demand??[]){
            if(!(layers.served&&served>0)&&!(layers.gaps&&missed>0)) continue;
            consider(x(u,v),y(u,v),{u,v,caption:(projection.current.grouped?text("cluster")+" · ":"")+fill(text("pointCounts"),{
                served:formatNumber(served),missed:formatNumber(missed)})},20);
        }
        if(!singleLine) for(const [key,points] of [["estimated",map.estimatedOrigins],["destinations",map.destinations]]){
            if(!layers[key]) continue;
            for(const [u,v,count] of points??[]) consider(x(u,v),y(u,v),{u,v,caption:text(key)+" · "+formatNumber(count)},8);
        }
        if(match?.id!=null) {setInspected(null);onPick(match.id,match.stop);}
        else setInspected(match);
    }

    function pan(x, y) {
        setView(current => ({ ...current, x: current.x + x, y: current.y + y }));
    }

    function resize(factor,event) {
        const rect=canvas.current?.getBoundingClientRect();
        const px=rect&&event ? event.clientX-rect.left-rect.width/2 : 0;
        const py=rect&&event ? event.clientY-rect.top-rect.height/2 : 0;
        setView(current=>{
            const zoom=Math.max(0.65,Math.min(12,current.zoom*factor));
            const ratio=zoom/current.zoom;
            return {...current,zoom,x:px+(current.x-px)*ratio,y:py+(current.y-py)*ratio};
        });
    }

    function layer(key, label, tone) {
        return h("button", { type: "button", className: "dbl-map-button dbl-layer", "aria-label":text(label),
            "aria-pressed": layers[key], onClick: () => setLayers(current => ({ ...current, [key]: !current[key] })) },
            h("span", { className: "dbl-map-key", style: { backgroundColor: tone } }),
            buttonLabel(text(key === "served" ? "mapCovered" : key === "gaps" ? "mapMissed" : label)));
    }

    return h("section", { className: "dbl-map-section", "aria-label": text("mapLabel") },
        bounds && h("div",{className:"dbl-map-toolbar"},
            h("div",{className:"dbl-segments dbl-views"},
                [false,true].map(v=>h("button",{key:String(v),type:"button",className:"dbl-segment","aria-pressed":density===v,
                    onClick:()=>{if(singleLine)onPick(null,-1);setDensity(v);setInspected(null);
                        if(v)setLayers(old=>({...old,served:true,gaps:true}));}},buttonLabel(text(v?"demandView":"streetView"))))),
            h("button",{type:"button",className:"dbl-map-button",ref:layerButton,"aria-expanded":showLayers,
                onClick:()=>setShowLayers(!showLayers)},buttonLabel(text("layers"))),
            h("div", { className: "dbl-map-zoom" },
                h("button", { type: "button", className: "dbl-map-button", "aria-label": text("mapZoomOut"),
                    onClick: () => resize(1 / 1.35) }, buttonLabel("−")),
                h("button", { type: "button", className: "dbl-map-button", "aria-label": text("mapZoomIn"),
                    onClick: () => resize(1.35) }, buttonLabel("+")),
                h("button", { type: "button", className: "dbl-map-button", onClick: () => {setInspected(null);setWhole(false);setView(INITIAL_VIEW);} },
                    buttonLabel(text("mapReset"))))),
        h("div", { className: "dbl-map-surface", ref: root },
            bounds&&showLayers&&h("div",{className:"dbl-map-toolbar dbl-layers",ref:layerMenu,role:"group","aria-label":text("layers")},
                !singleLine&&layer("served", "coveredOrigins", "#70dda2"),
                !singleLine&&layer("gaps", "missedOrigins", "#ffa459"),
                layer("stops", "showStops", "#f6edcf"),
                !singleLine&&!gap&&h("button",{type:"button",className:"dbl-map-button dbl-layer","aria-pressed":layers.numbers,
                    onClick:()=>setLayers(old=>({...old,numbers:!old.numbers}))},buttonLabel(text("routeLabels"))),
                !singleLine && existing.length>0 && layer("existingRoutes","existingRoutes","#c8a7ff"),
                !singleLine && map.destinations?.length>0 && layer("destinations","destinations","#6ad4ff"),
                !singleLine && map.estimatedOrigins?.length>0 && layer("estimated","estimated","#f9d76a"),
                h("button",{type:"button",className:"dbl-map-button dbl-layer","aria-pressed":whole,
                    onClick:()=>{setWhole(!whole);setView(INITIAL_VIEW);}},buttonLabel(text("wholeMap"))),
                h("button", { type:"button", className:"dbl-map-button dbl-layer", "aria-label":text("followCamera"), "aria-pressed":follow,
                    onClick: () => {setFollow(!follow); setView(INITIAL_VIEW);} }, buttonLabel(text("headingLock")))),
            bounds&&singleLine&&h("div",{className:"dbl-map-selection"},
                h("span",{className:"dbl-map-key",style:{backgroundColor:routeColor(focus)}}),
                h("strong",null,fill(text("onlyLine"),{n:focus+1})),
                !editing&&h("button",{type:"button",className:"dbl-map-button dbl-return",onClick:()=>onPick(null,-1)},buttonLabel(text("focusReturn")))),
            bounds&&!singleLine&&gaps.length>0&&!editing&&h("button",{type:"button",className:"dbl-map-button dbl-gap-jump",
                onClick:jumpGap},buttonLabel(text(gap?"gapNext":"gapJump"))),
            bounds&&nearest&&h("button",{type:"button",className:"dbl-nearest",disabled:busy,
                onClick:()=>onPick(nearest.id,nearest.i)},buttonLabel(fill(text("nearestStop"),{
                    line:nearest.id+1,stop:nearest.i+1,m:formatNumber(Math.round(nearest.distance))}))),
            bounds && !unsupported
                ? h("canvas", { className: "dbl-route-canvas", ref: canvas, role: "img", tabIndex: 0,
                    "aria-label": text("mapLabel"),
                    onMouseDown: event => { if (event.button === 0) drag.current = [event.clientX, event.clientY,false]; },
                    onMouseMove: event => {
                        if (!drag.current) return;
                        if(!drag.current[2] && Math.hypot(event.clientX-drag.current[0],event.clientY-drag.current[1])<4) return;
                        pan(event.clientX - drag.current[0], event.clientY - drag.current[1]);
                        drag.current = [event.clientX, event.clientY,true];
                    },
                    onMouseLeave: () => { drag.current = null; },
                    onMouseUp: event => { if(drag.current&&!drag.current[2]) pick(event); drag.current=null; },
                    onKeyDown: event => {
                        const movement = { ArrowLeft: [44,0], ArrowRight: [-44,0], ArrowUp: [0,44], ArrowDown: [0,-44] }[event.key];
                        if (movement) { event.preventDefault(); event.stopPropagation(); pan(...movement); }
                    },
                    onWheel: event => { event.preventDefault(); event.stopPropagation(); resize(event.deltaY < 0 ? 1.16 : 1 / 1.16,event); }
                })
                : h("div", { className: "dbl-map-placeholder" },
                    h(TransitMark, { large:true }),
                    h("h3", null, text(unsupported ? "mapUnavailable" : busy ? "loading" : "startGuide")),
                    !busy && !unsupported && h("div",{className:"dbl-welcome"},
                        h("p",{className:"dbl-note"},text(noTrips?"noDataTip":"welcomeB"))))),
        bounds && h("div", { className: "dbl-map-caption dbl-map-status","aria-live":"polite" },
            h("span",null,inspected ? inspected.caption : singleLine ? text("mapFocusHint") :
                gap ? fill(text("gapFound"),{rank:gapIndex+1,missed:formatNumber(gap[3])}) :
                showExisting ? text("existingMapHint") : text("mapDragHint")),
            !singleLine&&!gap&&h("div",{className:"dbl-map-legend"},
                layers.served&&h("span",null,h("i",{style:{backgroundColor:"#70dda2"}}),text("mapCovered")),
                layers.gaps&&h("span",null,h("i",{style:{backgroundColor:"#ffa459"}}),text("mapMissed")))));

}

function BaselineComparison({scenario,text,observed}) {
    if(!Number.isFinite(scenario.baselineLines)) return null;
    const format=value=>Number.isFinite(value) ? (observed ? text.number(value) : text.number(value,1)+"%") : "—";
    return h("section",{className:"dbl-baseline"},
        h("div",{className:"dbl-between"},
            h("strong",null,text("comparison")),
            h("span",{className:"dbl-muted"},text(observed?"records":"weightedRate"))),
        h("div",{className:"dbl-between"},
            h("span",null,text("oldNet")+" "+format(observed?scenario.baselineCovered:scenario.baselineWeighted)),
            h("strong",null,text("newNet")+" "+format(observed?scenario.combinedCovered:scenario.combinedWeighted))),
        observed && h("div",{className:scenario.lost>0?"dbl-route-warning":"dbl-gain"},
            fill(text("delta"),scenario)),
        observed && (scenario.nowTransfer>0||scenario.nowDirect>0) && h("p",
            {className:scenario.nowTransfer>0?"dbl-route-warning":"dbl-note"},fill(text("transferChange"),scenario)),
        scenario.duplicated>0 && h("p",{className:"dbl-route-warning"},fill(text("duplicated"),scenario)));
}

function PlanCoverage({ scenario, text, total, picked, showFleet }) {
    const [expanded, setExpanded] = useState(false);
    const available = scenario.token && Number.isFinite(scenario.weighted);
    const observed = scenario.recorded > 0;
    const percent = observed ? (100 * scenario.covered / scenario.recorded) : scenario.weighted;
    return h("section", { className: "dbl-summary" },
        h("div", { className:"dbl-stats" },
            h("div", {className:"dbl-stat dbl-stat--main"},
                h("span", null, text(observed || !available ? "planRate" : "weightedRate")),
                h("strong", null, available ? text.number(percent,1) + "%" : "…")),
            h("div", {className:"dbl-stat"}, h("span",null,text("picked")), h("strong",null,picked)),
            h("div", {className:"dbl-stat"}, h("span",null,text("offered")), h("strong",null,total))),
        available ? h("div", {className:"dbl-score"},
            h("p",{className:"dbl-measure-explain"},text("coverageDefinition")),
            h("div",{className:"dbl-score-track"},h("div",{className:"dbl-score-fill",style:{width:Math.max(0,Math.min(100,percent))+"%"}})),
            h("div",{className:"dbl-between"},
                h("span",{className:"dbl-total"},observed
                    ? fill(text("covered"), {covered:scenario.covered,recorded:scenario.recorded})
                    : fill(text("evaluatedPairs"), {covered:scenario.coveredPairs,total:scenario.pairs})),
                h("button",{type:"button",className:"dbl-text-action","aria-expanded":expanded,
                    onClick:()=>setExpanded(!expanded)},buttonLabel(text("tileDetails")))),
            showFleet && Number.isFinite(scenario.day) && h("p",{className:"dbl-fleet-summary"},fill(text("chosenFleet"),scenario)),
            h(BaselineComparison,{scenario,text,observed}),
            expanded && h("div",{className:"dbl-breakdown"},
                Number.isFinite(scenario.baselineLines) && h("p",{className:"dbl-note"},fill(text("baseline"),scenario)),
                scenario.contributions?.length>0 && h("p",{className:"dbl-note"},text("contributionsHint")),
                h("p",{className:"dbl-note"},fill(text("moreHint"),{count:total})),
                observed && h("strong",{className:"dbl-route-warning"},fill(text("unservedCount"),{count:scenario.recorded-scenario.covered})),
                observed && h("p",{className:"dbl-note"},fill(text("previewWeighted"),{count:text.number(scenario.weighted,1)})),
                observed && Number.isFinite(scenario.assessed) && h("p",{className:"dbl-note"},fill(text("demandSplit"),scenario)),
                observed && scenario.unmapped>0 && h("p",{className:"dbl-note"},Number.isFinite(scenario.noAccess)
                    ? fill(text("demandLoss"),scenario) : fill(text("unmapped"),{count:scenario.unmapped})),
                h("p",{className:"dbl-note"},text("countHint")),
                h("p",{className:"dbl-note"},text("directHint"))))
            : h("p",{className:"dbl-note"},text("measuring")));
}

function StopOrder({ item, editing, editable, onEdit, save, stopFocus, onStopFocus, text }) {
    const original=item.stops.map((_,index)=>index);
    const indices=editing?.indices ?? original;
    const changed=indices.length!==original.length || indices.some((index,i)=>index!==i);
    const fixed=item.hub ? 1 : 0;
    function update(index,direction) {
        const next=indices.slice();
        if(direction===0) next.splice(index,1);
        else [next[index],next[index+direction]]=[next[index+direction],next[index]];
        onEdit({...editing,indices:next,history:[...editing.history,indices]});
        onStopFocus(-1);
    }
    const command=(key,disabled,action)=>h("button",{type:"button",className:"dbl-order-command",disabled,onClick:action},
        buttonLabel(text(key)));
    return h("section",{className:"dbl-order"},
        h("div",{className:"dbl-between"},
            h("h4",null,text("stopSequence")),
            editable && !editing && h("button",{className:"dbl-text-action",type:"button",
                onClick:()=>onEdit({id:item.id,indices:original,history:[]})},buttonLabel(text("alter")))),
        editing&&h("p",{className:"dbl-note"},text(item.hub?"readOnlyStop":"editingHint")),
        indices.map((index,j)=>{
            const stop=item.stops[index];
            return h("div",{className:"dbl-stop-row",key:index},
                h("button",{type:"button",className:"dbl-stop-item",
                    "aria-pressed":stopFocus===index,onClick:()=>onStopFocus(stopFocus===index?-1:index)},
                    buttonLabel((j+1)+". "+(index===0&&item.hubName ? item.hubName :
                        stop.name || fill(text("unnamedStop"),{count:index+1})))),
                editing && j>=fixed && h("div",{className:"dbl-inline"},
                    command("up",j<=fixed,()=>update(j,-1)),
                    command("down",j+1>=indices.length,()=>update(j,1)),
                    command("skip",indices.length<=(item.hub?2:3),()=>update(j,0))));
        }),
        editing && h("div",{className:"dbl-inline"},
            h(Action,{disabled:!editing.history.length,onClick:()=>onEdit({...editing,
                indices:editing.history[editing.history.length-1],history:editing.history.slice(0,-1)})},text("revert")),
            h(Action,{onClick:()=>onEdit(null)},text("cancel")),
            item.edited && h(Action,{onClick:()=>save([])},text("original")),
            h(Action,{tone:"primary",disabled:!changed,onClick:()=>save(indices)},text("recompute"))));
}

function lineKind(item) {
    return item.hub?"kindHub":item.Connector?"kindLong":item.Express?"kindFast":item.Feeder?"kindShort":"kindTrunk";
}

function lineEnds(item,text) {
    const stops=item.stops;
    if(stops.length<2) return "";
    const a=stops[0];
    let distance=-1,index=1;
    for(let i=1;i<stops.length;i++){
        const d=(stops[i].x-a.x)**2+(stops[i].z-a.z)**2;
        if(d>distance){distance=d;index=i;}
    }
    const start=item.hubName||a.name, far=stops[index].name;
    if(start&&far&&start!==far)return fill(text("stopPair"),{a:start,b:far});
    return fill(text("draftDistance"),{n:index+1});
}

function RouteImpact({item,effect,observed,text}) {
    const stat=(label,n)=>h("div",{className:"dbl-impact-stat"},
        h("span",null,text(label)),h("strong",null,fill(text("tripUnit"),{n:text.number(n)})));
    const known=observed&&Number.isFinite(effect?.assigned);
    return h("div",{className:"dbl-line-impact"},
        h("strong",null,text("linePurpose")),
        h("p",null,text(lineKind(item))),
        known&&h("div",{className:"dbl-clocks"},stat("impactAssigned",effect.assigned),stat("impactLoss",effect.unique)),
        known&&h("strong",null,fill(text("impactDirect"),{d:text.number(effect.assigned-effect.transfers),t:text.number(effect.transfers)})),
        known&&h(Fold,{label:text("impactDetails")},h("p",null,text("impactExplain"))),
        effect&&!known&&h("p",null,fill(text("contribution"),{unique:effect.unique,weighted:formatNumber(effect.weighted??0)})),
        Number.isFinite(effect?.dayBuses)&&h("p",null,fill(text("fleetGuess"),{d:effect.dayBuses,n:effect.nightBuses})),
        );
}

function PreviewRoutes({ scenario, ids, selected, onToggle, routeById, focus, onFocus, stopFocus, onStopFocus, text,
    metrics, editing, onEdit, save, query, setQuery, comparing, pinned=false, notes }) {
    const effects=useMemo(()=>new Map((metrics.contributions??[]).map(row=>[row.id,row])),[metrics]);
    const [filter,setFilter]=useState("filterAll");
    const [ranked,setRanked]=useState(false);
    useEffect(()=>{setFilter("filterAll");setRanked(false);},[scenario.token,comparing]);
    const mode=editing||!onToggle?"filterAll":filter;
    useEffect(()=>{
        if(focus!=null&&((mode==="filterLeft"&&selected.has(focus))||(mode==="filterPicked"&&!selected.has(focus))))
            setFilter("filterAll");
    },[focus,mode,selected]);

    const needle=query.trim().toLowerCase();
    const matches=ids.filter(id=>{
        if(mode==="filterPicked"&&!selected.has(id)||mode==="filterLeft"&&selected.has(id))return false;
        if(!needle)return true;
        const route=routeById.get(id);
        return route && [id+1,route.hubName,...(route.streets??[]),...route.stops.map(stop=>stop.name)]
            .some(name=>name!=null&&String(name).toLowerCase().includes(needle));
    });
    if (!scenario.token) return null;
    if(ranked&&effects.size)matches.sort((a,b)=>(effects.get(b)?.unique??-1)-(effects.get(a)?.unique??-1));
    return h("section", { className:"dbl-preview-routes"+(pinned?" dbl-pinned":"")+(effects.size?" dbl-has-impact":"") },
        !pinned&&!comparing&&h("div", { className: "dbl-route-heading" },
            h("h3", null, text("routeList")),
            h("span",null,fill(text("routesSelected"),{count:selected.size}))),
        onToggle&&!editing&&!scenario.hubOnly&&h("p",{className:"dbl-mini-guide"},text(comparing?"compareText":"routeSelectHint")),
        !pinned&&focus != null && !editing && h(Action, { onClick: () => onFocus(null) }, text("showAllRoutes")),
        !editing&&(ids.length>5 || query) && h("input",{type:"text",className:"dbl-search",value:query,title:text("howPick"),
            placeholder:text("routeSearch"),"aria-label":text("routeSearch"),
            disabled:!!editing,onChange:event=>setQuery(event.currentTarget.value),onInput:event=>setQuery(event.currentTarget.value),
            onKeyDown:event=>{if(event.key==="Escape"&&query){event.stopPropagation();setQuery("");}}}),
        onToggle&&!editing&&!scenario.hubOnly&&h("div",{className:"dbl-filter-box"},
            h("div",{className:"dbl-segments",role:"group","aria-label":text("filterList")},
                ["filterAll","filterPicked","filterLeft"].map((key,i)=>h("button",{className:"dbl-segment",key,type:"button",
                    "aria-pressed":mode===key,onClick:()=>{onFocus(null);setFilter(key);}},
                    buttonLabel(text(comparing&&i===0?"filterAllLabel":key)+" "+[ids.length,selected.size,ids.length-selected.size][i])))),
            effects.size>0&&metrics.recorded>0&&h("button",{type:"button",className:"dbl-text-action","aria-label":text(ranked?"sortDefault":"filterValue"),title:text(ranked?"sortDefault":"filterValue"),"aria-pressed":ranked,
                onClick:()=>setRanked(!ranked)},buttonLabel(text(ranked?"shortDefault":"shortImpact")))),
        h(pinned?PlannerSidebar:window.React.Fragment,pinned?{text,resetKey:query+"|"+mode+"|"+ranked+"|"+scenario.token+"|"+comparing}:null,
        !matches.length && !notes && h("p",{className:"dbl-note"},text("noMatches")),
        matches.map(id => {
            const item = routeById.get(id);
            if (!item) return null;
            const active = focus === id;
            const effect=effects.get(id);
            return h("div", { key:id, "data-dbl-route":String(id) },
                h("div", { className:"dbl-route-row"+(active?" dbl-row-expanded":"")+(effect?" dbl-with-impact":"") },
                    h("button", { type: "button", className: "dbl-route-item", "aria-pressed": active,
                    disabled:!!editing, style: { borderLeftColor: routeColor(id) }, onClick: () => onFocus(active ? null : id) },
                    h("div",{className:"dbl-route-label"},
                    h("strong", { className: "dbl-button-label" }, fill(text("routeName"), { count: id + 1 }) + " · " +
                        text(item.hub ? "hubRoute" : item.Connector ? "longRoute" : item.Express ? "expressRoute" : item.Feeder ? "feederRoute" : "trunkRoute") +
                        (item.hubName ? " · " + item.hubName : "")),
                    h("span",{className:"dbl-ends"},lineEnds(item,text)),
                    h("span", { className: "dbl-button-label dbl-distance" }, fill(text("routeFacts"), { stops: item.stops.length, cycle: text.number((item.cycleMeters ?? 0) / 1000) })),
                    item.edited && h("span",{className:"dbl-unique"},text("savedRoute"))),
                    comparing?h("div",{className:"dbl-compare-cells"},
                        h("div",{className:"dbl-compare-cell"},h("span",null,text("compareUse")),
                            h("strong",null,effect&&metrics.recorded>0&&Number.isFinite(effect.assigned)?text.number(effect.assigned):"—")),
                        h("div",{className:"dbl-compare-cell"},h("span",null,text("compareLoss")),
                            h("strong",null,effect&&metrics.recorded>0?text.number(effect.unique):"—")),
                        h("span",{className:"dbl-verdict"+(effect?.duplicate?" dbl-overlap":"")},text(!selected.has(id)?"insightTest":!effect?"insightPending":
                            effect.duplicate?"duplicate":!metrics.recorded?"insightEstimate":effect.unique>0?"insightStrong":"insightAlt"))):
                    effect && (metrics.recorded>0 || effect.duplicate) && h("span",{className:effect.duplicate?"dbl-overlap":"dbl-unique"},
                        effect.duplicate ? text("duplicate") : Number.isFinite(effect.assigned)?
                            fill(text("tripShare"),{n:text.number(effect.assigned),k:text.number(effect.unique)}):fill(text("unique"),{count:effect.unique}))),
                    onToggle && h("button", { type: "button", className: "dbl-map-button dbl-route-choice", "aria-pressed": selected.has(id),
                        "aria-label":text(selected.has(id) ? "selectedYes" : "selectedNo")+" · "+fill(text("lineNumber"),{n:id+1}),
                        onClick: () => onToggle(id) },
                        selected.has(id) && h("span",{className:"dbl-tick","aria-hidden":true}),
                        buttonLabel(text(selected.has(id) ? "selectedYes" : "selectedNo")))),
                active && h("div", { className: "dbl-preview-route-details" },
                    !editing&&h(RouteImpact,{item,effect,observed:metrics.recorded>0,text}),
                    item.hub && h("p", { className: "dbl-note" },
                        fill(text("hubSampleCount"), { count: item.hubObservations })),
                    item.streets?.length > 0 && h(Fold,{label:text("streetNames")},
                        h("p",{className:"dbl-note"},item.streets.join(" · "))),
                    h(StopOrder,{item,editable:!!onToggle,editing:editing?.id===id?editing:null,onEdit,save,
                        stopFocus,onStopFocus,text})));
        }),notes));
}

function PlannerSidebar({ children, text, drawer = false, resetKey }) {
    const scroller = useRef(null);
    const rail = useRef(null);
    const drag = useRef(null);
    const [thumb, setThumb] = useState({ height: 100, top: 0 });
    useEffect(() => {
        if (scroller.current) scroller.current.scrollTop = 0;
    }, [resetKey]);
    function updateThumb() {
        const el = scroller.current;
        if (!el || !el.clientHeight || !el.scrollHeight) return;
        const height = Math.min(100, Math.max(8, 100 * el.clientHeight / el.scrollHeight));
        const max = el.scrollHeight - el.clientHeight;
        const top = max > 0 ? (100 - height) * el.scrollTop / max : 0;
        setThumb(previous => previous.height === height && previous.top === top ? previous : { height, top });
    }
    useEffect(() => {
        const frame = requestAnimationFrame(updateThumb);
        window.addEventListener("resize", updateThumb);
        function move(event) {
            const current = drag.current;
            if (!current || !scroller.current) return;
            scroller.current.scrollTop = current.top + (event.clientY - current.y) * current.ratio;
            updateThumb();
        }
        function release() { drag.current = null; }
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", release, true);
        window.addEventListener("blur", release);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("resize", updateThumb);
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", release, true);
            window.removeEventListener("blur", release);
        };
    }, [children]);
    function beginDrag(event) {
        const el = scroller.current;
        const bounds = rail.current?.getBoundingClientRect();
        if (!el || !bounds || thumb.height >= 100) return;
        event.preventDefault();
        event.stopPropagation();
        const max = el.scrollHeight - el.clientHeight;
        const travel = bounds.height * (100 - thumb.height) / 100;
        if (travel <= 0) return;
        if (event.target === rail.current) {
            const position = event.clientY - bounds.top - bounds.height * thumb.height / 200;
            el.scrollTop = max * Math.max(0, Math.min(1, position / travel));
            updateThumb();
        }
        drag.current = { y: event.clientY, top: el.scrollTop, ratio: max / travel };
    }
    function scrollKey(event) {
        const el = scroller.current;
        const offsets = { ArrowDown: 40, ArrowUp: -40, PageDown: el.clientHeight, PageUp: -el.clientHeight };
        if (event.key === "Home") el.scrollTop = 0;
        else if (event.key === "End") el.scrollTop = el.scrollHeight;
        else if (offsets[event.key] != null) el.scrollTop += offsets[event.key];
        else return;
        event.preventDefault();
        updateThumb();
    }
    return h("aside", { className: drawer ? "dbl-planner-sidebar dbl-drawer-scroll" : "dbl-planner-sidebar" },
        h("div", { className: "dbl-sidebar-scroll", ref: scroller, tabIndex: 0, onScroll: updateThumb,
            onClick: () => requestAnimationFrame(updateThumb) }, children),
        h("div", { className: "dbl-scroll-rail", style:{opacity:thumb.height<100?1:0}, ref: rail, tabIndex: thumb.height < 100 ? 0 : -1,
            role: "scrollbar", "aria-label": text("scrollPanel"), "aria-orientation": "vertical",
            "aria-valuemin": 0, "aria-valuemax": 100,
            "aria-valuenow": thumb.height < 100 ? Math.round(100 * thumb.top / (100 - thumb.height)) : 0,
            onKeyDown: scrollKey, onMouseDown: beginDrag },
            h("div", { className: "dbl-scroll-thumb", style: { top: thumb.top + "%", height: thumb.height + "%" } })));
}

const fleetModes = ["manual","baseFleet","adaptive"];
function FleetModes({ text, value, change, inherit, disabled }) {
    return h("div",{className:"dbl-choices",role:"group","aria-label":text("fleetMode")},
        (inherit ? [-1,0,1,2] : [0,1,2]).map(mode=>{
            const key=fleetModes[mode] ?? "inherit";
            return h("button",{type:"button",className:"dbl-choice",key:mode,"aria-label":text(key),
                "aria-pressed":mode===value,disabled,onClick:()=>change(mode)},
                h("span",{className:"dbl-radio"}),
                h("div",{className:"dbl-choice-copy"},h("strong",null,text(key)),h("span",null,text(key+"Note"))));
        }));
}

function HelpCenter({text}) {
    const [query,setQuery]=useState("");
    const topics=["whyCount","whyMap","whyMapLabels","whySettings","whyCover","whyDelta","whyCounts","whySave","whyKinds","whyFleet","whyService","whyTrials","whyRepair","whyLock","whyRisk","whyDistances"];
    const aliases={
        whyFleet:"配车 基准 动态目标 自适应 调车 车辆数 候车 等车 频率 昼夜 手动 fleet target baseline queue headway adaptive",
        whyRepair:"修复此线 步行接入 断路 断线 重算 repair",
        whyLock:"锁定 移交玩家 手动 交还 解除 lock release",
        whyCover:"没有人坐 零乘客 0乘客 乘客 覆盖率 coverage",
        whyMap:"橙色 缺口 未覆盖 gap",whyMapLabels:"地图数字 编号 站序 停靠",
        whyCounts:"OD 采集 潜在需求 实际客流 上学 上班 出行",
        whyKinds:"枢纽专线 机场 港口 火车站 骨干线 终点站",
        whySave:"缓存 重读 读档 存档 一天 数据",
        whyRisk:"删除 清空 清除 重建 撤销 撤回",
        whyCount:"条数 勾选 采纳 预览 生成",whyDelta:"重复 独有 贡献 新增 减少"
    };
    const results=topics.filter(key=>(text(key)+text(key+"Body")+" "+(aliases[key]??"")).toLowerCase().includes(query.trim().toLowerCase()));
    return h("div",{className:"dbl-help"},
        h("h3",null,text("guideTitle")),
        h("input",{className:"dbl-search",value:query,placeholder:text("helpFind"),"aria-label":text("helpFind"),
            onInput:e=>setQuery(e.currentTarget.value),onChange:e=>setQuery(e.currentTarget.value)}),
        results.length===0 && h("p",{className:"dbl-note"},text("noHelp")),
        results.map(key=>h("section",{key,className:"dbl-help-item"},h("strong",null,text(key)),h("p",null,text(key+"Body")))));
}

const changeOptions=["autoImprove","autoStructure","autoRelocate","autoJudge"];
function RepairMap({offer,text,cameraX,cameraZ}){
    const ref=useRef(null);
    const [available,setAvailable]=useState(true);
    useEffect(()=>{
        const surface=ref.current, map=offer.siteMap, point=offer.candidate;
        if(!surface||!point||!map)return;
        const ctx=surface.getContext?.("2d");
        if(!ctx){setAvailable(false);return;}
        const draw=()=>{
            const bounds=surface.getBoundingClientRect();
            const w=Math.round(bounds.width),hgt=Math.round(bounds.height);
            if(w<20||hgt<20)return;
            const px=Math.min(2,window.devicePixelRatio||1);
            surface.width=Math.round(w*px);surface.height=Math.round(hgt*px);
            ctx.setTransform(px,0,0,px,0,0);
            const cx=(map.x+point.x)/2, cz=(map.z+point.z)/2;
            const size=Math.hypot(cameraX,cameraZ);
            const a=size>0?cameraX/size:1,b=size>0?cameraZ/size:0;
            const scale=Math.min(w-55,hgt-42)/Math.max(105,Math.hypot(point.x-map.x,point.z-map.z));
            const x=(u,v)=>w/2+scale*((u-cx)*a+(v-cz)*b);
            const y=(u,v)=>hgt/2+scale*((u-cx)*b-(v-cz)*a);
            ctx.lineJoin="round";ctx.lineCap="round";
            for(const focus of [false,true]){
                ctx.beginPath();
                for(const road of map.roads){
                    if((road[0]===point.road)!==focus)continue;
                    ctx.moveTo(x(road[1],road[2]),y(road[1],road[2]));
                    for(let i=3;i<road.length;i+=2)ctx.lineTo(x(road[i],road[i+1]),y(road[i],road[i+1]));
                }
                ctx.lineWidth=focus?5:2.5;
                ctx.strokeStyle=focus?"#5babea":"#38586e";
                ctx.stroke();
            }
            const ox=x(map.x,map.z),oy=y(map.x,map.z),tx=x(point.x,point.z),ty=y(point.x,point.z);
            const circle=(u,v,r,fill,stroke,width)=>{
                ctx.beginPath();ctx.arc(u,v,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
                ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
            };
            circle(ox,oy,10,"#142637","#ffb164",3);
            circle(tx,ty,6,"#68edbc","#092130",2);
            const dx=point.dx*a+point.dz*b,dy=point.dx*b-point.dz*a;
            ctx.strokeStyle="#68edbc";ctx.lineWidth=3;ctx.beginPath();
            ctx.moveTo(tx+dx*5,ty+dy*5);ctx.lineTo(tx+dx*15,ty+dy*15);ctx.stroke();
        };
        const frame=requestAnimationFrame(draw);
        window.addEventListener("resize",draw);
        return ()=>{cancelAnimationFrame(frame);window.removeEventListener("resize",draw);};
    },[offer.token,cameraX,cameraZ]);
    return available&&h("div",{className:"dbl-repair-map"},
        h("canvas",{ref,className:"dbl-repair-surface",role:"img","aria-label":text("siteLegend")}),
        h("p",null,text("siteLegend")));
}

function TrialPanel({text,row=null,state=null,disabled=false,compact=false,close=null,goPending=null}) {
    const config=readState(useValue(automationBinding),{});
    const current=readState(useValue(stateBinding),{});
    const e=config.evolution;
    if(!e)return null;
    const offer=e.offer;
    const members=offer?.members??(e.building?e.buildMembers:e.members)??[];
    const member=row ? members.find(m=>m.key===row.key&&m.version===row.version) : members[0];
    if(row && (offer||e.kind||e.building) && !member)
        return h("section",{className:"dbl-trial"},h("h3",null,text("evolutionHeading")),
            h("p",null,fill(text("pendingElsewhere"),{n:(offer?.oldNumbers||e.oldNumbers||[]).join(" / ")||"—"})),
            h(Action,{onClick:goPending},text("seePending")));
    const stats=(key,item)=>h("div",{className:"dbl-trial-stat"},
        h("strong",null,text(key)+"  ·  "+fill(text("sampleCount"),{n:item.samples})),
        h("p",null,item.samples?fill(text("trialMetric"),{waiting:formatNumber(item.waiting),aboard:formatNumber(item.aboard),vehicles:formatNumber(item.vehicles),wait:text.number(item.wait)}):"—"));
    function send(action,value=0){
        const target=action==="inspect"?row:member;
        if(!target)return;
        if(action==="cancelBuild")value=e.buildId;
        if(["delegate","hold","review"].includes(action))value=e.trialId;
        trigger(group,"evolve",JSON.stringify({key:target.key,version:target.version,epoch:current.cityEpoch??0,action,value}));
    }
    const numbers=items=>(items||[]).map(n=>fill(text("lineNumber"),{n:n||"—"})).join(" / ");
    const trial=!!e.kind;
    const canDelegate=config.autoJudge&&!config.paused;
    if(compact&&!trial)return null;
    return h("section",{className:"dbl-trial"},
        h("h3",null,trial?text("kind"+e.kind)+"  ·  "+text(e.automatic?"trialAuto":"trialHuman"):text("evolutionHeading")),
        row&&!trial&&!offer&&h("p",null,text("trialIntro")),
        row&&!trial&&h("div",{className:"dbl-inline"},[1,2,3,4].map(k=>h(Action,{key:k,disabled:disabled||e.working||!!offer,
            onClick:()=>send("inspect",k)},text("inspect"+k)))),
        !row&&!trial&&!offer&&h("p",null,text("manualGuide")),
        e.message&&h("strong",{role:"status"},text(e.message)),
        e.building&&h("div",{className:"dbl-inline"},h(Action,{disabled:!member,onClick:()=>send("cancelBuild")},text("cancelTrialBuild"))),
        offer&&h("div",{className:"dbl-trial-stat"},
            h("strong",null,text("kind"+offer.kind)+"  ·  "+fill(text("changePreview"),{lines:numbers(offer.oldNumbers),sizes:offer.sizes.join(" + ")})),
            offer.siteMap&&offer.candidate&&h(RepairMap,{offer,text,cameraX:current.cameraRightX??1,cameraZ:current.cameraRightZ??0}),
            offer.siteCount>0&&h("div",{className:"dbl-inline"},
                offer.siteCount>1&&h(Action,{disabled:e.working||current.busy,onClick:()=>send("previousSite",offer.token)},text("prevRepairSite")),
                h("strong",null,fill(text("siteChoice"),offer)),
                offer.siteCount>1&&h(Action,{disabled:e.working||current.busy,onClick:()=>send("nextSite",offer.token)},text("nextRepairSite")),
                close&&h(Action,{disabled:e.working||current.busy,onClick:()=>{send("locateSite",offer.token);close();}},text("siteLocate"))),
            h("p",null,fill(text(offer.reason),offer)),h("p",null,text(offer.createsStop?"siteExplain":"evolutionGuide")),
            h("div",{className:"dbl-inline"},
                h(Action,{disabled:e.working||current.busy,onClick:()=>send("dismiss",offer.token)},text("declineChange")),
                h(Action,{tone:"primary",disabled:!member||disabled||e.working||current.busy,onClick:()=>send("start",offer.token)},
                    numbers(offer.oldNumbers)+" · "+text(offer.createsStop?"buildAndTry":"launchChange")))),
        trial&&h("p",null,fill(text("trialLines"),{a:numbers(e.oldNumbers),b:numbers(e.newNumbers)})),
        (trial||(!row&&!!e.decision))&&h("div",{className:"dbl-trial-results"},
            e.before?.samples>0&&e.after?.samples>0&&Number.isFinite(e.after.wait-e.before.wait)&&
                h("strong",{className:e.after.wait>e.before.wait?"dbl-route-warning":"dbl-positive"},
                    fill(text("waitDelta"),{v:(e.after.wait>e.before.wait?"+":"")+formatNumber(Math.round((e.after.wait-e.before.wait)*10)/10)})),
            stats("beforeTrial",e.before),stats("afterTrial",e.after),
            h("p",null,text("trialRead"))),
        trial&&h("div",{className:"dbl-inline"},
            h(Action,{onClick:()=>send("review")},text("reviewNow")),
            !e.locked&&e.automatic&&h(Action,{onClick:()=>send("hold")},text("holdNow")),
            !e.locked&&!e.automatic&&canDelegate&&h(Action,{onClick:()=>send("delegate")},text("delegateNow"))),
        trial&&row&&h("p",null,text("trialReturn")),
        trial&&state&&!compact&&h(SwapReview,{state,text,embedded:true,local:true}));
}

function opsSend(epoch,action,value,row,flags=0,targets=[]){
    trigger(group,"cityOperations",JSON.stringify({epoch,action,value,key:row?.key||0,version:row?.version||0,
        night:flags,targets:targets.map(r=>r.key+"/"+r.version)}));
}
function Pick({text,labels,value,onPick,disabled=false}){
    return h("div",{className:"dbl-op-picks"},labels.map((key,i)=>h(Action,{key,disabled,
        "aria-pressed":value===i,tone:value===i?"primary":"secondary",onClick:()=>onPick(i)},text(key))));
}
const reviewLevels=["opsIgnore","opsWarn","opsReduce","opsReplace"];
const opFill=(text,key,params)=>fill(text(key),params);
const usageText=(text,m,o)=>!m.valid?text("opsWaitData"):m.age<Math.ceil(o.protection*128/24)?text("opsGuard"):
    !m.ready?opFill(text,"opsWaiting",{now:m.samples,total:Math.ceil(o.hours*128/24)}):
    opFill(text,"opsOccupancy",{avg:m.mean,peak:m.peak});
function CityPage({config,text,epoch,busy,tab,inspect}){
    const o=config.operations;
    const rows=readState(useValue(operationsBinding),[]);
    const [price,setPrice]=useState(String(o.price));
    const [flags,setFlags]=useState(1);
    const [confirm,setConfirm]=useState(null);
    const [draft,edit]=useState({});
    const f=(key,values)=>opFill(text,key,values);
    const tip=label=>h("p",{className:"dbl-note"},label);
    const sheet=(...body)=>h("section",{className:"dbl-sheet"},...body);
    const title=label=>h("h3",null,label);
    const send=(key,v)=>{setConfirm(null);opsSend(epoch,key,v);};
    const disabled=busy||config.paused;
    const item=(label,content)=>h("div",{className:"dbl-op-row"},h("strong",null,text(label)),content);
    const pick=(labels,value,onPick,off=disabled)=>h(Pick,{text,labels,value,onPick,disabled:off});
    const num=s=>/^[0-9]+$/.test(String(s).normalize("NFKC").trim())?Number(String(s).normalize("NFKC").trim()):NaN;
    const input=(label,v,set)=>h("input",{"aria-label":text(label),className:"dbl-search dbl-op-input",value:v,
        type:"text",inputMode:"numeric",onChange:e=>set(e.currentTarget.value),onInput:e=>set(e.currentTarget.value)});
    const action=(label,onClick,off,tone="primary")=>h(Action,{tone,onClick,disabled:off},text(label));
    let contents;
    if(tab===1){
        const p=num(price);
        const candidates=rows.filter(r=>flags&1 && (r.owned||r.ops?.follow||flags&2) && !r.locked&&!r.edited&&!r.inTrial&&
            r.service?.canPrice && r.serviceResult!=="servicePending" && (flags&4||!r.ops?.independent));
        const token=[p,flags,...candidates.map(r=>r.key+"/"+r.version)].join(",");
        const ok=p===0||(p>=o.min&&p<=o.max);
        const apply=()=>{opsSend(epoch,"bulkPrice",p,null,flags,candidates);setConfirm(null);};
        const off=busy||!ok||o.confirming>0||!o.max;
        contents=h("div",{className:"dbl-duo"},
            sheet(title(f("opsDefault",{p:o.price})),
                h("div",{className:"dbl-service-row"},input("opsCityPrice",price,v=>{setPrice(v);setConfirm(null);}),
                    action("opsAllFree",()=>{setPrice("0");setConfirm(null);},busy,"secondary")),
                tip(ok?text("opsCityTip"):f("lineRange",{min:o.min,max:o.max})+" "+text("opsCityTip")),
                pick(["opsFuture","opsExisting"],flags&1,v=>setFlags(v),busy),
                flags&1?pick(["opsMod","opsHand"],(flags>>1)&1,v=>setFlags((flags&~2)+v*2),busy):null,
                flags&1?pick(["opsKeep","opsOverride"],(flags>>2)&1,v=>setFlags((flags&~4)+v*4),busy):null),
            sheet(title(text("opsScope")),tip(f("opsTarget",{n:candidates.length,skip:rows.length-candidates.length})),
                candidates.length>0&&h("p",{className:"dbl-op-list"},candidates.slice(0,24).map(r=>f("lineNumber",{n:r.number})).join(" · ")+(candidates.length>24?" …":"")),
                confirm===token?h("div",{className:"dbl-draft-card",role:"alert"},
                  tip(f("opsPriceApply",{n:candidates.length,p})),
                  h("div",{className:"dbl-inline"},action("cancel",()=>setConfirm(null),false,"secondary"),
                    action("opsDo",apply,off))):action("opsApply",()=>candidates.length?setConfirm(token):apply(),off),
                !!(o.confirming+o.confirmed+o.failed)&&tip(f("opsConfirm",{ok:o.confirmed,wait:o.confirming,fail:o.failed}))));
    }else if(tab===2){
        const gap=Math.max(0,o.needed+o.reserved-o.supply);
        contents=h("div",{className:"dbl-duo"},
            sheet(title(text("opsShare")),tip(text("opsShareTip")),
                pick(["opsOff","opsOn"],+o.balance,v=>send("balance",v)),
                o.balance&&pick(["opsCost","opsEven","opsRiders"],o.priority,v=>send("priority",v)),
                o.balance&&tip(f("opsTargetLoad",{n:[80,65,50][o.priority]})),
                o.balance&&!rows.some(r=>r.owned&&r.effectiveMode===2)&&tip(text("opsDispatchOff"))),
            sheet(title(!o.sampled?text("opsWaitData"):text(gap?"opsDeficit":"opsFull")),
                o.sampled&&h("div",{className:"dbl-op-figures"},[["opsCapacity",o.supply],["opsReserve",o.reserved],
                    ["opsNeed",o.needed],["opsGive",o.requested]].map(([k,n])=>h("div",{key:k},h("span",null,text(k)),h("strong",null,n+" "+text("vehicleUnit"))))),
                o.sampled&&tip(gap?f("opsNeedMore",{n:gap}):text("opsSupplyOk"))));
    }else{
        const low=rows.filter(r=>r.ops?.low&&r.ops.level>0&&r.owned);
        const valid=[["hours",6,168],["protection",0,168],["threshold",1,30]].every(([k,min,max])=>{
            const v=num(draft[k]??o[k]);return v>=min&&v<=max;});
        const field=(label,k)=>item(label,input(label,draft[k]??String(o[k]),v=>edit({...draft,[k]:v})));
        contents=h("div",{className:"dbl-duo"},
            sheet(title(text("opsLowMode")),pick(reviewLevels,o.review,v=>send("review",v)),
                tip(text("opsLow"+o.review)),tip(f("opsCriteria",{h:o.hours,p:o.protection,v:o.threshold})),
                h(Fold,{label:text("opsTune")},
                    field("opsWindow","hours"),field("opsGrace","protection"),field("opsThreshold","threshold"),
                    tip(text("opsHourBounds")),tip(text("opsHourHint")),tip(text("opsOccHint")),
                    action("opsSaveReview",()=>{for(const k of Object.keys(draft))send(k,num(draft[k]));edit({});},
                        !valid||disabled||!Object.keys(draft).length)),
                (o.review===3||o.withdraw||rows.some(r=>r.ops?.mode===3))&&h("div",{className:"dbl-op-alert"},
                    title(text("opsAutoRemove")),tip(text("opsRemoveNote")),
                    o.withdraw?action("opsOff",()=>send("withdraw",0),false,"secondary"):
                    confirm==="remove"?h("div",{className:"dbl-inline"},action("cancel",()=>setConfirm(null),false,"secondary"),
                        action("opsAllow",()=>send("withdraw",1),disabled,"danger")):
                    action("opsOn",()=>setConfirm("remove"),disabled,"secondary"))),
            sheet(title(f("opsFlagged",{n:low.length})),!low.length&&tip(text("opsNone")),
                low.map(r=>h("div",{className:"dbl-op-row",key:r.key},h(Action,{onClick:()=>inspect(r)},f("opsCheckOne",{n:r.number})),
                    h("span",null,usageText(text,r.ops,o)))),tip(text("opsOwnTip")),tip(text("opsMore"))));
    }
    return h("div",{className:"dbl-op-content"},o.message&&h("p",{className:"dbl-op-result",role:"status"},text(o.message)),contents);
}
function LineReview({row,text,epoch,blocked}){
    const config=readState(useValue(automationBinding),{});
    const o=config.operations,m=row.ops;
    const [confirm,ask]=useState(null);
    if(!o||!m)return null;
    const send=(action,value)=>{ask(null);opsSend(epoch,action,value,row,action==="withdrawLine"?m.coverVersion:0);};
    const canRemove=m.coverKey>0&&m.low&&m.level>0;
    const cover=m.coverKey+"/"+m.coverVersion;
    const local=m.priority??-1;
    return h("div",{className:"dbl-service-block"},
        h(Fold,{label:text("opsFleetLine")+" · "+text(["opsCost","opsEven","opsRiders","opsNoShare"][local]||"opsUseCity")},
            h(Pick,{text,labels:["opsUseCity","opsCost","opsEven","opsRiders","opsNoShare"],value:local+1,disabled:blocked,onPick:i=>send("fleetLine",i-1)}),
            h("p",null,!o.balance||row.effectiveMode!==2?text("opsNotSharing"):local===3?text("opsNoShareTip"):
                fill(text("opsTargetLoad"),{n:[80,65,50][local<0?o.priority:local]}))),
        h("strong",null,text("opsStatus")+" · "+text(reviewLevels[m.level])),
        h("p",null,usageText(text,m,o)),
        h(Pick,{text,labels:["opsUseCity",...reviewLevels],value:m.mode+1,disabled:blocked,onPick:i=>send("reviewLine",i-1)}),
        h("p",null,text("opsLow"+m.level)),
        m.level===3&&!o.withdraw&&h("p",null,text("opsOnlyReview")),
        m.low&&m.level>0&&h("p",null,canRemove?fill(text("opsAlternative"),{n:m.cover}):text("opsProtected")),
        canRemove&&m.level===3&&o.withdraw&&h("p",null,fill(text("opsReviewSteps"),{v:m.reviewed})),
        canRemove&&(row.aboard||row.waiting)?h("p",null,text("opsEmpty")):canRemove&&
            (confirm===cover?h("div",{role:"alert"},h("p",null,fill(text("opsRetireConfirm"),{n:row.number})),
                h(Action,{onClick:()=>ask(null)},text("cancel")),
                h(Action,{tone:"danger",disabled:blocked,onClick:()=>send("withdrawLine",m.coverKey)},text("opsRetire"))):
                h(Action,{disabled:blocked,onClick:()=>ask(cover)},text("opsRetire"))),
        ["opChecking","opBusy","opSaved","opUnsafe"].includes(o.message)&&h("p",{role:"status"},text(o.message)));
}
function Automation({ text, busy, state,inspect }) {
    const [tab,setTab]=useState(0);
    const config = readState(useValue(automationBinding), {});
    const [pending, setPending] = useState(null);
    useEffect(()=>{
        if(!pending)return;
        const frame=requestAnimationFrame(()=>{
            const panel=document.querySelector(".dbl-drawer .dbl-sidebar-scroll");
            const confirm=document.querySelector(".dbl-permission-"+pending+" .dbl-action--primary");
            if(!confirm||!panel)return;
            const end=confirm.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom;
            if(end>0)panel.scrollTop+=end+15;
        });
        return ()=>cancelAnimationFrame(frame);
    },[pending]);
    if (!Number.isInteger(config.fleetMode)) return h("p",{className:"dbl-note"},text("unavailable"));
    function change(key,value) {
        setPending(null);
        trigger(group,"setAutomation",JSON.stringify({key,value}));
    }
    const planning=config.autoExpand||config.autoSuggest;
    const checks=planning||config.autoRepair||config.operations?.review>1||config.operations?.balance||changeOptions.some(k=>config[k]);
    const stopped=config.paused||config.suspended;
    const status=config.paused?"autoStopped":config.suspended?"autoSome":checks||config.fleetMode?"autoLive":"autoOff";
    const time=(n,past)=>!Number.isFinite(n)||n<0?"—":n===0?text(past?"justNow":"clockReady"):
        n<60?fill(text(past?"agoMin":"leftMin"),{n}):fill(text(past?"agoHour":"leftHour"),{hr:Math.floor(n/60),min:n%60});
    function clock(name,when,enabled=true){
        return h("div",{className:"dbl-clock"},h("span",null,text(name)),
            h("strong",null,!enabled?text("timeOff"):stopped&&name!=="clockLast"?text("clockWait"):when));
    }
    const recent=config.recent??[];
    function permission(key){
                    const enabled=!!config[key];
                    const disabled=(changeOptions.includes(key)?state.busy&&!(enabled&&config.evolution?.building):busy)||(config.paused&&(!enabled||!changeOptions.includes(key))&&key!=="deepDiagnostics");
                    return h("div",{key,className:"dbl-setting-card dbl-permission-"+key+((key==="autoExpand"||changeOptions.includes(key))?" dbl-warn-card":"")},
                        h("div",{className:"dbl-setting-editor"},
                            h("h3",null,text(key+"Title")),
                            h("button",{type:"button",className:"dbl-switch",role:"switch","aria-label":text(key),
                                "aria-checked":enabled,disabled,onClick:()=>enabled?change(key,0):setPending(key===pending?null:key)},
                                buttonLabel(text(enabled?"enabled":"disabled")))),
                        pending===key&&!enabled&&h("p",{className:"dbl-setting-description"},text(key+"Help")),
                        pending===key&&!enabled&&changeOptions.includes(key)&&key!=="autoJudge"&&h("p",{className:"dbl-route-warning"},text("evolutionGuide")),
                        pending===key&&!enabled&&h("div",{className:"dbl-inline"},
                            h(Action,{onClick:()=>setPending(null)},text("cancel")),
                            h(Action,{tone:"primary",disabled,onClick:()=>change(key,1)},text("confirmEnable"))));
                };
    function history(){return h(Fold,{label:text("autoHistory")},
        h("div",{className:"dbl-clocks"},
            clock("clockLast",config.lastScan<0?text("noScan"):time(config.lastScan,true)),
            clock("clockNext",time(config.nextScan,false),checks),
            clock("clockPlan",time(config.nextPlan,false),planning)),
        !recent.length&&h("p",{className:"dbl-note"},text("historyNone")),
        recent.map((event,i)=>h("div",{key:i,className:"dbl-event"},
            h("span",null,time(event.ago,true)),
            h("strong",null,event.key==="dispatchChanged"?fill(text(event.key),{n:event.line}):
                (event.line?fill(text("lineNumber"),{n:event.line})+" · ":"")+text(event.key)))));}
    return h("div",{className:"dbl-studio dbl-auto"},
        h("div",{className:"dbl-context"+(stopped?" dbl-amber":"")},
            h("div",{className:"dbl-context-copy"},
                h("strong",null,text(status)),config.paused&&h("span",null,text("blockedAuto"))),
            typeof config.paused==="boolean"&&h(Action,{tone:config.paused?"primary":"secondary",disabled:state.busy&&!config.evolution?.building,
                onClick:()=>change("paused",config.paused?0:1)},text(config.paused?"autoResume":"autoPause"))),
        config.operations&&h(Pick,{text,labels:["opsMain","opsFares","opsFleet","opsReview"],value:tab,onPick:v=>{setTab(v);setPending(null);}}),
        config.operations&&tab!==0?h(CityPage,{key:tab,tab,config,epoch:state.cityEpoch??0,text,busy,inspect}):h("div",{className:"dbl-op-main"},
        (config.evolution?.kind||config.evolution?.offer||config.evolution?.building||config.evolution?.message)?h(TrialPanel,{text,state}):null,
        state.pendingSwap&&!config.evolution?.kind&&h(SwapReview,{state,text,embedded:true}),
        planning&&(state.manualDraft||config.newDemand===false)&&h("p",{className:"dbl-note"},text(state.manualDraft?"autoDraft":"waitNew")),
        h("div",{className:"dbl-duo"},
            h("section",{className:"dbl-sheet"},
                h("h3",null,text("fleetMode")),
                h(FleetModes,{text,value:config.fleetMode,change:mode=>change("fleetMode",mode),disabled:busy||config.paused})),
            h("section",{className:"dbl-sheet"},
                h("h3",null,text("permitAuto")),
                ["autoSuggest","autoRepair","autoExpand"].map(permission),
                h(Fold,{label:text("autoChanges")},[...changeOptions,"deepDiagnostics"].map(permission)))),
            history()));

}

function serviceIssue(row) {
    if (row.status==="missingAccess") return "missingAccess";
    if (row.status!=="inService") return row.status;
    return row.issue || "inService";
}

function priority(row) {
    const issue=serviceIssue(row);
    if (["pathBroken","missingAccess"].includes(issue)) return 3;
    if (["noVehicle","sustainedQueue","noPassengers"].includes(issue)) return 2;
    return issue==="routing" ? 1 : 0;
}

function ServiceEditor({row,text,busy,paused,epoch,drafts}) {
    const id=epoch+"/"+row.key+"/"+row.version;
    const [draft,updateDraft]=useState(()=>drafts.get(id)||{});
    function setDraft(next){
        const value=typeof next==="function"?next(draft):next;
        if(Object.keys(value).length)drafts.set(id,value);else drafts.delete(id);
        updateDraft(value);
    }
    const city=readState(useValue(automationBinding),{}).operations;
    const v=row.service;
    const owned=row.owned===true;
    const pending=row.serviceResult==="servicePending";
    const blocked=busy||row.inTrial||pending;
    const protectedLine=row.locked||row.edited;
    const external=row.manualPolicy&&!v.hasFleetPolicy;
    const raw=(key,base)=>draft[key]??String(base??"");
    const number=(key,base)=>{
        const value=raw(key,base).normalize("NFKC").trim();
        return /^[0-9]+$/.test(value) ? Number(value) : NaN;
    };
    const savedCap=row.ops?.fleetLimit??0;
    const cap=number("fleetLimit",savedCap);
    const price=number("fare",v.fare), count=number("count",v.count);
    const day=number("day",row.day), night=number("night",row.night);
    const valid=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
    const held=paused||protectedLine||row.manualPolicy||v.hasFleetPolicy;
    const canPlan=!held&&valid(day,1,row.maxPlan)&&valid(night,1,row.maxPlan);
    function submit(action,value=0,nightValue=0){
        if(blocked)return;
        if(action==="inheritPrice"){const next={...draft};delete next.fare;setDraft(next);}
        if(action==="price"&&value===0){
            const next={...draft,fare:"0"};
            if(v.fare===0)delete next.fare;
            setDraft(next);
        }
        trigger(group,"editService",JSON.stringify({key:row.key,version:row.version,epoch,owned,action,value,night:nightValue}));
    }
    // Keep unconfirmed edits through a rejection, a line switch or a delayed policy update.
    useEffect(()=>{
        const next={...draft};
        let changed=false;
        for(const [key,value] of Object.entries({count:v.count,fare:v.fare,day:row.day,night:row.night,fleetLimit:savedCap})){
            if(key in next && String(value)===next[key].normalize("NFKC").trim()){delete next[key];changed=true;}
        }
        if(changed)setDraft(next);
    },[v.count,v.fare,row.day,row.night,savedCap]);
    function input(key,label,base,disabled=false){
        function edit(e){const value=e.currentTarget.value;
            const next={...draft,[key]:value};if(value===String(base))delete next[key];setDraft(next);}
        return h("div",{className:"dbl-service-field"},h("span",null,text(label)),
            h("input",{type:"text",inputMode:"numeric","aria-label":text(label),className:"dbl-search",value:raw(key,base),
                onChange:edit,onInput:edit,disabled:!!row.inTrial||disabled}),
            key in draft&&h("span",{className:"dbl-route-warning"},fill(text("inUse"),{v:base})));
    }
    const button=(label,ok,onClick,tone="secondary")=>h(Action,{disabled:blocked||!ok,onClick,tone},text(label));
    const note=(key,values={})=>h("p",null,fill(text(key),values));
    const fare=value=>value===0?text("rideFree"):String(value);
    return h("section",{className:"dbl-service-editor"},
        Object.keys(draft).length>0&&h("div",{className:"dbl-between dbl-draft-card"},
            h("strong",null,text("draftService")),h(Action,{onClick:()=>setDraft({})},text("discardDraft"))),
        row.serviceResult&&h("p",{role:"status"},text(row.serviceResult)),
        busy ? note("lineBusy") : row.inTrial ? note("lineTrial") : protectedLine && note("serviceProtection"),
        h("div",{className:"dbl-service-block"},
            h("h4",null,text("serviceFleetTitle")),
            h("strong",null,fill(text("fleetReadout"),{count:v.count||"—",actual:row.vehicles})),
            v.canCount&&h("div",{className:"dbl-service-row"},input("count","gameTarget",v.count,external),
                button("saveFixed",!external&&valid(count,v.min,v.max),()=>submit("count",count),"primary"),
                v.hasFleetPolicy&&button("undoTarget",true,()=>submit("releaseCount"))),
            !v.canCount&&v.hasFleetPolicy&&button("undoTarget",true,()=>submit("releaseCount")),
            external?note("serviceExternal"):!v.canCount?note(row.status==="routing"?"lineMissing":"unavailableCount"):
                !valid(count,v.min,v.max)?note("lineRange",v):
                h("p",null,fill(text("shortRange"),v),owned&&!v.hasFleetPolicy&&!protectedLine?" · "+text("dispatchNote"):"")),
        h("div",{className:"dbl-service-block"},
            h("h4",null,text("serviceFareTitle")),
            h("strong",null,fill(text("ticketReadout"),{charged:fare(v.charged)})),
            v.canPrice&&v.charged!==v.fare&&note("waitingPrice",{fare:fare(v.fare)}),
            v.canPrice&&h("div",{className:"dbl-service-row"},input("fare","ticketEdit",v.fare),
                button("savePrice",price===0||valid(price,v.fareMin,v.fareMax),()=>submit("price",price),"primary"),
                button("editFree",true,()=>submit("price",0))),
            note(v.canPrice?"priceRange":"unavailablePrice",v),
            row.ops&&city&&v.canPrice&&h("div",{className:"dbl-op-row"},
                h("span",null,!owned&&!row.ops.follow?text("opsSkipHand"):text(row.ops.independent?"opsLocal":city.price!==v.fare?"opsNotSynced":"opsLinked")+" · "+fill(text("opsDefault"),{p:city.price})),
                (row.ops.independent||city.price!==v.fare||(!owned&&!row.ops.follow))&&h(Action,{disabled:blocked,onClick:()=>submit("inheritPrice")},fill(text("opsBack"),{p:city.price}))),
            row.ops&&city&&!row.ops.independent&&note("opsLocalTip")),
        owned&&row.ops&&h(Fold,{label:text("fleetCapHeading")+" · "+(savedCap?fill(text("fleetCapCount"),{n:savedCap}):text("fleetCapUnlimited"))},
            h("div",{className:"dbl-service-block"},
                note("fleetCapHint"),
                h("div",{className:"dbl-service-row"},input("fleetLimit","fleetCapField",savedCap),
                    button("fleetCapSave",valid(cap,0,10000)&&cap!==savedCap,()=>opsSend(epoch,"fleetLimit",cap,row),"primary")),
                !valid(cap,0,10000)&&note("fleetCapBad"),
                row.effectiveMode!==2&&note("fleetCapInactive"),
                city?.message==="opSaved"&&h("p",{role:"status"},text("opSaved")))),
        owned&&h(Fold,{label:text("planHeading")},
            held ? note(protectedLine?"serviceHold":paused?"planPaused":external?"serviceExternal":"serviceFixed") :
            h("div",{className:"dbl-service-block"},
                note("fleetDayNight"),
                h("div",{className:"dbl-service-row"},input("day","dayCount",row.day),input("night","nightCount",row.night)),
                !canPlan&&note("lineRange",{min:1,max:row.maxPlan}),
                h("div",{className:"dbl-inline"},button("savePlan",canPlan,()=>submit("plan",day,night),"primary"),
                    button("saveAdaptive",canPlan,()=>submit("adaptivePlan",day,night))))));
}

function RouteControl({row, text, busy, trialPending, canLocate,goPending,drafts,section,setSection}) {
    const owned=row.owned!==false;
    const epoch=readState(useValue(stateBinding),{}).cityEpoch??0;
    const [confirm,setConfirm]=useState(null);
    const prompt=useRef(null);
    useEffect(()=>{
        if(!confirm)return;
        const frame=requestAnimationFrame(()=>{
            const panel=document.querySelector(".dbl-fleet-detail .dbl-sidebar-scroll");
            if(panel&&prompt.current)panel.scrollTop+=prompt.current.getBoundingClientRect().top-panel.getBoundingClientRect().top-8;
        });
        return ()=>cancelAnimationFrame(frame);
    },[confirm]);
    const {paused,operations:cityOps}=readState(useValue(automationBinding),{});
    const suspended=row.locked||row.edited;
    const history=Array.isArray(row.history)?row.history:[];
    const peak=Math.max(1,...history.map(sample=>sample.waiting));
    const issue=serviceIssue(row);
    const target=row.effectiveMode===2 ? row.dynamicTarget : row.effectiveMode===1 ? row.target : 0;
    const tracking=!paused&&target>0&&!suspended&&!row.manualPolicy&&row.status!=="offDuty";
    const gap=target-row.vehicles;
    function command(action,value=1) {
        setConfirm(null);
        trigger(group,"manageRoute",JSON.stringify({key:row.key,version:row.version,epoch,action,value}));
    }
    function task(label,help,onClick,disabled=false,danger=false) {
        return h("div",{className:"dbl-task"},
            h(Action,{onClick,disabled,tone:danger?"danger":"secondary"},text(label)),
            h("span",null,text(help)));
    }
    const metric=(name,value,unit)=>h("div",{className:"dbl-reading"},
        h("span",null,text(name)),h("div",{className:"dbl-unit"},h("strong",null,value),h("span",null,text(unit))));
    const title=fill(text("lineNumber"),{n:row.number||"—"});
    return h("div",{className:"dbl-line-view"},
        section==="overview"&&h("div",{className:"dbl-summary"},
        h("div",{className:"dbl-readings"},
            metric("stationQueue",row.waiting,"personUnit"),
            metric("avgTime",row.samples&&row.waiting>0&&Number.isFinite(row.avgWait)?text.number(row.avgWait):"—","minuteUnit"),
            metric("actualFleet",row.vehicles,"vehicleUnit"),
            metric("boardCount",row.aboard,"personUnit")),
        owned&&row.ops&&h("div",{className:"dbl-op-row"},h("strong",null,cityOps?usageText(text,row.ops,cityOps):text("opsWaitData")),
            row.ops.desired>0&&h("span",null,fill(text("opsLineShare"),{need:row.ops.desired,given:row.dynamicTarget}))),
        h("section",{className:"dbl-advice dbl-advice-"+priority(row)},
            !["inService","sustainedQueue"].includes(issue)&&h("p",null,text(issue+"Tip")),
            row.issueLeg>0&&h("strong",null,fill(text("fault"),{leg:row.issueLeg})),
            row.failed>0&&h("p",null,fill(text("brokenLeg"),row)),
            row.repairState&&h("strong",null,text(row.repairState)),
            tracking&&row.effectiveMode===2&&target<row.target&&
                h("p",null,text((row.ops?.desired??0)>target?"fleetSharedLower":"quietCut")),
            owned&&h("p",null,fill(text(tracking?"currentPlan":"baseOnly"),{base:row.target,target})),
            tracking&&issue==="sustainedQueue"&&h("p",null,gap>0?fill(text("underFleet"),{gap}):text("enoughFleet")),
            h("div",{className:"dbl-access-line"},fill(text("accessBrief"),row))),
        history.length>0&&h("div",{className:"dbl-history"},
            h("span",null,fill(text("levelHint"),row)),
            h("div",{className:"dbl-chart",role:"img","aria-label":history.map(sample=>sample.waiting).join(", ")},
                history.map((sample,i)=>h("span",{className:"dbl-bar",key:i,
                    style:{height:Math.max(4,100*sample.waiting/peak)+"%"},title:String(sample.waiting)})))),
        owned&&row.manualPolicy&&h("p",{className:"dbl-route-warning"},text("gamePolicy"))),
        section==="service"&&row.service&&h(ServiceEditor,{row,text,busy,paused,epoch,drafts}),
        row.inTrial&&section!=="trial"&&h(Action,{onClick:goPending},text("seePending")),
        section==="trial"&&owned&&h("div",{className:"dbl-service-anchor"},
            (suspended||row.manualPolicy||busy)&&h("p",{className:"dbl-route-warning"},
                text(busy?"lineBusy":suspended?"serviceHold":"serviceFixed")),
            h(TrialPanel,{text,row,goPending,close:canLocate,disabled:busy||suspended||row.manualPolicy||trialPending})),
        section==="actions"&&owned&&Number.isInteger(row.version)&&h("div",{className:"dbl-line-control"},
            h("div",{className:"dbl-between"},h("h3",null,text("fleetMode")),
                h("span",{className:"dbl-muted"},suspended?text(row.locked?"lockedLine":"editedLine"):paused?text("autoStopped"):text("actualPolicy")+" · "+text(fleetModes[row.effectiveMode]??"manual"))),
            h(FleetModes,{text,inherit:true,value:row.fleetMode,change:mode=>command("fleetMode",mode),
                disabled:busy||suspended||paused||row.manualPolicy||row.serviceResult==="servicePending"}),
            row.ops&&h(LineReview,{key:row.key+"/"+row.version,row,text,epoch,blocked:busy||row.inTrial}),
            h("div",{className:"dbl-between"},h("h3",null,text("lineActions")),
                h("button",{type:"button",className:"dbl-text-action",onClick:()=>setSection("overview")},buttonLabel(text("jumpBack")))),
            (trialPending||busy||paused||row.manualPolicy)&&h("p",{className:"dbl-note"},
                text(busy?"lineBusy":trialPending?"trialWait":paused?"planPaused":"serviceFixed")),
            task("repair","repairNote",()=>command("repair"),busy||suspended||trialPending),
            task(row.locked?"unlock":"lock",row.locked?"unlockNote":"lockNote",()=>command("locked",row.locked?0:1),busy),
            row.edited&&task("acceptEdits","editExplain",()=>setConfirm("acceptEdits"),busy),
            task("transfer","releaseHelp",()=>setConfirm("release"),busy||trialPending,true),
            confirm&&h("div",{className:"dbl-draft-card",role:"alert",ref:prompt},
                h("p",{className:"dbl-route-warning"},title+" · "+text(confirm==="release"?"releaseHelp":"editExplain")),
                h("div",{className:"dbl-inline"},
                    h(Action,{onClick:()=>setConfirm(null)},text("cancel")),
                    h(Action,{tone:"danger",disabled:busy,onClick:()=>command(confirm)},text(confirm==="release"?"confirmRelease":"confirmEdits"))))));
}

function PassengerTrend({text}){
    const series=readState(useValue(passengerSeriesBinding),{});
    const [period,setPeriod]=useState(0);
    const [hover,setHover]=useState(null);
    const canvas=useRef(null);
    const values=series[["daily","weekly","monthly"][period]];
    const shown=hover??(values?.length??0)-1;
    const max=Math.max(1,...(values??[]));
    useEffect(()=>{
        if(!values?.length||!canvas.current)return;
        const surface=canvas.current;
        const ctx=surface.getContext?.("2d");
        if(!ctx)return;
        function draw(){
            const width=Math.round(surface.clientWidth),height=Math.round(surface.clientHeight);
            if(width<60||height<40)return;
            const scale=Math.min(2,window.devicePixelRatio||1);
            surface.width=Math.round(width*scale);surface.height=Math.round(height*scale);
            ctx.setTransform(scale,0,0,scale,0,0);
            ctx.clearRect(0,0,width,height);
            const left=50,right=width-15,top=12,bottom=height-16;
            const step=values.length>1?(right-left)/(values.length-1):0;
            const x=i=>values.length>1?left+step*i:(left+right)/2;
            const y=n=>bottom-(bottom-top)*n/max;
            ctx.font="11px sans-serif";
            ctx.textAlign="right";
            ctx.textBaseline="middle";
            ctx.strokeStyle="#355165";ctx.fillStyle="#b6cfdb";ctx.lineWidth=1;
            for(let i=0;i<=2;i++){
                const value=Math.round(max*i/2),level=bottom-(bottom-top)*i/2;
                ctx.beginPath();ctx.moveTo(left,level);ctx.lineTo(right,level);ctx.stroke();
                ctx.fillText(text.number(value),left-6,level);
            }
            ctx.strokeStyle="#6ce2c6";ctx.lineJoin="round";ctx.lineWidth=2.5;
            ctx.beginPath();
            values.forEach((v,i)=>i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)));
            ctx.stroke();
            ctx.fillStyle="#9cf2dc";
            if(shown>=0&&shown<values.length){
                ctx.beginPath();ctx.arc(x(shown),y(values[shown]),4,0,Math.PI*2);ctx.fill();
            }
        }
        draw();
        window.addEventListener("resize",draw);
        return ()=>window.removeEventListener("resize",draw);
    },[values,shown,max,text]);
    function readPoint(event){
        if(!canvas.current||!values?.length)return;
        const rect=canvas.current.getBoundingClientRect();
        const portion=(event.clientX-rect.left-50)/Math.max(1,rect.width-65);
        setHover(Math.min(values.length-1,Math.max(0,Math.round(portion*(values.length-1)))));
    }
    return h("section",{className:"dbl-boardings"},
        h("div",{className:"dbl-between"},
            h("h3",null,text("boardingHeading")),
            h(Pick,{text,labels:["boardingDay","boardingWeek","boardingMonth"],value:period,onPick:v=>{setPeriod(v);setHover(null);}})),
        !!values?.length&&h("strong",{className:"dbl-boarding-total"},
            fill(text(hover==null?"boardingLatest":"boardingPoint"),{n:text.number(values[shown]??values[values.length-1])})),
        values?.length?h("canvas",{ref:canvas,className:"dbl-boarding-chart",role:"img","aria-label":text("boardingHeading"),
            onMouseMove:readPoint,onMouseLeave:()=>setHover(null)}):h("div",{className:"dbl-boarding-empty"},text("boardingNoData")),
        h("p",{className:"dbl-note"},(period===0?text("boardingSingleDay"):fill(text("boardingPeriod"),{n:[1,7,30][period]}))+" · "+text("boardingDescription")),
        h(Fold,{label:text("boardingCarHeading")},h("p",{className:"dbl-note"},text("boardingCars"))));
}
function OperationsReport({text,inspect}) {
    const source=useValue(operationsBinding);
    const rows=useMemo(()=>readState(source,[]).slice().sort((a,b)=>priority(b)-priority(a)||b.waiting-a.waiting||a.number-b.number),[source]);
    const peak=rows.reduce((n,r)=>Math.max(n,r.waiting||0),1);
    const sum=k=>rows.reduce((n,r)=>n+(r[k]||0),0);
    return h("section",{className:"dbl-report"},
        h(PassengerTrend,{text}),
        h("div",{className:"dbl-report-head"},h("strong",null,fill(text("issuesCount"),{n:rows.filter(priority).length})),
            h("span",null,fill(text("liveReport"),{n:rows.length,v:sum("vehicles"),p:sum("aboard")}))),
        h("p",{className:"dbl-note"},text("snapshotInfo")),
        !rows.length&&h("p",null,text("emptyFleet")),
        rows.map(r=>h("button",{key:r.key+"/"+r.version,type:"button",className:"dbl-report-row",onClick:()=>inspect(r)},
            h("strong",null,fill(text("lineNumber"),{n:r.number||"—"})),
            h("span",{className:"dbl-health dbl-health-"+priority(r)},text(serviceIssue(r))),
            h("span",{className:"dbl-wait-stat"},text("stationQueue")+" "+(r.waiting??"—"),
                h("span",{className:"dbl-wait-track"},h("span",{style:{width:((r.waiting||0)*100/peak)+"%",
                    backgroundColor:priority(r)?"#ffbf78":"#66cdb8"}}))),
            h("span",null,text("avgTime")+" "+(r.waiting&&Number.isFinite(r.avgWait)?text.number(r.avgWait)+" "+text("minuteUnit"):"—")),
            h("span",null,text("actualFleet")+" "+(r.vehicles??"—")),
            h("span",null,text("boardCount")+" "+(r.aboard??"—")),
            h("strong",{className:"dbl-positive"},text("inspectLine")+" ›"))));
}

function FleetMonitor({text,busy,trialPending,canLocate,goPending,drafts,initial}) {
    const [section,setSection]=useState(initial?.section||"overview");
    const epoch=readState(useValue(stateBinding),{}).cityEpoch??0;
    const reply=readState(useValue(lineSelectionBinding),{});
    const [opening,setOpening]=useState(null);
    const [failed,setFailed]=useState(false);
    function selectNative(row,open){
        const request=++lineSelectionRequest;
        setFailed(false);
        setOpening(open?request:null);
        trigger(group,"selectBusLine",JSON.stringify({key:row.key,version:row.version,epoch,action:open?"open":"select",value:request}));
    }
    useEffect(()=>{
        if(!opening)return;
        if(reply.epoch===epoch&&reply.request===opening){
            setOpening(null);
            if(reply.success)canLocate();
            else setFailed(true);
            return;
        }
        const timer=setTimeout(()=>{setOpening(null);setFailed(true);},4000);
        return ()=>clearTimeout(timer);
    },[opening,reply.request,epoch]);
    const [issuesOnly,setIssuesOnly]=useState(false);
    const [byQueue,setByQueue]=useState(false);
    const [query,setQuery]=useState("");
    const [opened,setOpened]=useState(initial?.id||initial||null);
    const rows=readState(useValue(operationsBinding),[]);

    const key=row=>row.key+"/"+row.version;
    const filtered=rows.filter(row=>(!issuesOnly||priority(row))&&String(row.number).includes(query.trim()));
    filtered.sort((a,b)=>(byQueue?b.waiting-a.waiting:priority(b)-priority(a))||a.number-b.number||a.key-b.key);
    const current=filtered.find(row=>key(row)===opened)??filtered[0];
    const currentKey=current?key(current):null;
    useEffect(()=>{ if(opened!==currentKey)setOpened(currentKey); },[currentKey,opened]);
    const activeSection=current?.owned===false&&["trial","actions"].includes(section)?"overview":section;
    if(!rows.length) return h("p",{className:"dbl-note"},text("emptyFleet"));
    const choose=row=>{
        setOpened(key(row));
        selectNative(row,false);
    };
    function shortcut(kind,label){
        return h("button",{className:"dbl-preset",type:"button","aria-pressed":activeSection===kind,
            onClick:()=>setSection(kind)},buttonLabel(text(label)));
    }
    return h("div",{className:"dbl-fleet-workspace"},
        h("div",{className:"dbl-fleet-list"},
            h("div",{className:"dbl-list-tools"},
                h("strong",null,fill(text("issuesCount"),{n:rows.filter(priority).length})),
                h("input",{className:"dbl-search",type:"text",placeholder:text("findLine"),"aria-label":text("findLine"),
                    value:query,onInput:e=>setQuery(e.currentTarget.value),onChange:e=>setQuery(e.currentTarget.value)}),
                h("div",{className:"dbl-inline"},[["issuesOnly",issuesOnly,setIssuesOnly],["queueSort",byQueue,setByQueue]].map(([name,value,set])=>
                    h("button",{type:"button",key:name,className:"dbl-preset","aria-pressed":value,
                        onClick:()=>{set(!value);setOpened(null);}},buttonLabel(text(name)))))),
            h(PlannerSidebar,{text,drawer:true,resetKey:query+byQueue+issuesOnly},
                filtered.map(row=>h("button",{className:"dbl-line-pick",type:"button",key:key(row),
                    "aria-pressed":row===current,onClick:()=>choose(row)},
                    h("div",{className:"dbl-between"},h("strong",null,fill(text("lineNumber"),{n:row.number||"—"})),
                        h("span",{className:"dbl-health dbl-health-"+priority(row)},text(serviceIssue(row)))),
                    h("span",null,text("stationQueue")+" "+row.waiting+"  ·  "+text("actualFleet")+" "+row.vehicles))))),
        h("div",{className:"dbl-fleet-detail"},
            current&&h("div",{className:"dbl-line-nav"},
                h("strong",null,fill(text("lineNumber"),{n:current.number||"—"})+" · "+text(serviceIssue(current))),
                h(Action,{tone:"secondary",disabled:!!opening,onClick:()=>selectNative(current,true)},
                    opening?text("nativeWait"):fill(text("nativeOpen"),{n:current.number||"—"})),
                failed&&h("span",{role:"alert",className:"dbl-route-warning"},text("nativeFailed")),
                h("div",{className:"dbl-inline dbl-line-tabs"},shortcut("overview","overview"),current.service&&shortcut("service","serviceJump"),
                    current.owned!==false&&shortcut("trial","trialJump"),current.owned!==false&&shortcut("actions","lineActions"))),
            current?h(PlannerSidebar,{text,drawer:true,resetKey:key(current)+activeSection},
                h(RouteControl,{key:key(current)+activeSection,row:current,text,busy,trialPending,canLocate,goPending,drafts,section:activeSection,setSection})):
                h("p",{className:"dbl-note"},text(query?"noMatches":"noIssues"))));
}

function SwapReview({state,text,embedded=false,local=false}) {
    const [choice,setChoice]=useState(null);
    const revision=state.swapRevision??0;
    const decision=choice&&choice.revision===revision&&choice.epoch===state.cityEpoch?choice.keep:null;
    function setDecision(keep){setChoice(keep===null?null:{keep,revision,epoch:state.cityEpoch});}
    return h("section",{className:"dbl-swap",role:"status"},
        !embedded&&h(TrialPanel,{text,state,compact:true}),
        !local&&h("strong",null,text("swapTitle")),
        !local&&h("p",{className:"dbl-note"},fill(text("swapDetail"),state)),
        decision===null ? h("div",{className:"dbl-inline"},
            ...[true,false].map(keep=>h(Action,{key:String(keep),disabled:state.busy,
                onClick:()=>setDecision(keep)},text(local?(keep?"keepTrial":"undoTrial"):(keep?"finishSwap":"undoSwap"))))) :
            h("div",null,h("p",{className:"dbl-route-warning"},text(local?(decision?"keepTrial":"undoTrial"):(decision?"finishSwap":"undoSwap"))+" · "+text("swapHint")),
                h("div",{className:"dbl-inline"},
                    h(Action,{onClick:()=>setDecision(null)},text("cancel")),
                    h(Action,{tone:"danger",disabled:state.busy,onClick:()=>{
                        setDecision(null);trigger(group,"resolveSwap",JSON.stringify({epoch:state.cityEpoch??0,value:revision,action:decision?"keep":"undo"}));
                    }},text("confirmAction")))));
}

function StopThumbnail({item}){
    const [failed,setFailed]=useState(false);
    if(item.icon&&!failed)return h("img",{className:"dbl-icon",src:item.icon,alt:"",onError:()=>setFailed(true)});
    const shelter=/shelter|canopy|pavilion|候车亭|候車亭/i.test(item.id);
    return h("div",{className:"dbl-icon dbl-fallback","aria-hidden":true},
        h("div",{className:"dbl-sign-pole"}),h("div",{className:"dbl-sign-face"}),
        shelter&&h("div",{className:"dbl-roof"}),shelter&&h("div",{className:"dbl-bench"}),h("div",{className:"dbl-curb"}));
}
function AssetChoices({title,description,items,chosen,onChange,busy,text,empty,children,locate,actions}){
    const [search,setSearch]=useState("");
    const shown=items.filter(item=>item.name.toLowerCase().includes(search.trim().toLowerCase()));
    return h("section",{className:"dbl-studio dbl-assets"},
        h("h3",null,text(title)),!actions&&h("p",{className:"dbl-note"},text(description)),actions,
        h("div",{className:"dbl-between dbl-count-head"},
            h("strong",null,fill(text("chosenCount"),{n:chosen.length,total:items.length})),
            h("button",{type:"button",className:"dbl-text-action",disabled:busy||!items.length,
                onClick:()=>onChange(chosen.length===items.length?[]:items.map(item=>item.id))},
                buttonLabel(text(chosen.length===items.length?"selectNone":"selectEvery")))),
        items.length>6&&h("input",{type:"text",className:"dbl-search",placeholder:text("assetSearch"),"aria-label":text("assetSearch"),
            value:search,onChange:e=>setSearch(e.currentTarget.value),onInput:e=>setSearch(e.currentTarget.value)}),
        !shown.length&&h("p",{className:"dbl-note"},text(items.length?"noAssetMatch":empty)),
        shown.map(item=>{
            const checked=chosen.includes(item.id);
            return h("div",{key:item.id,className:"dbl-resource"},h("button",{type:"button",className:"dbl-asset","aria-pressed":checked,"aria-label":item.label||item.name,
                disabled:busy,onClick:()=>onChange(checked?chosen.filter(id=>id!==item.id):[...chosen,item.id])},
                !locate&&!item.vehicle&&h(StopThumbnail,{item}),
                h("div",{className:"dbl-asset-name"},item.type&&h("span",null,item.type),h("strong",null,item.name),item.detail&&h("span",null,item.detail)),
                h("span",{className:"dbl-select-mark"},text(checked?"selectedMark":"chooseMark"))),
                locate&&h(Action,{disabled:busy,onClick:()=>locate(item.id),"aria-label":text("siteLocate")+" · "+item.name},text("siteLocate")));
        }),children);
}

function PlannerPanel({ onClose, text, lang, draft }) {
    const state = readState(useValue(stateBinding), EMPTY_PREVIEW);
    const mapJson = useValue(previewMapBinding);
    const scenarioJson = useValue(previewScenarioBinding);
    const computedJson = useValue(selectionBinding);
    const computed = useMemo(() => readState(computedJson, EMPTY_PREVIEW), [computedJson]);
    const vehicleModelsJson = useValue(vehicleModelsBinding);
    const buses = useMemo(()=>readState(vehicleModelsJson,[]),[vehicleModelsJson]);
    const stopModelsJson = useValue(stopModelsBinding);
    const catalogue=useMemo(()=>readState(stopModelsJson,[]).map(x=>typeof x==="string"?{name:x}:x),[stopModelsJson]);
    const stopModels=catalogue.map(x=>x.name);
    const drafts=useMemo(()=>draft.current.services||(draft.current.services=new Map()),[draft]);
    const [reportLine,setReportLine]=useState(null);
    const hubChoices = readState(useValue(hubChoicesBinding), []);
    const localization = useLocalization();
    const map = useMemo(() => readState(mapJson, EMPTY_PREVIEW), [mapJson]);
    const scenario = useMemo(() => readState(scenarioJson, EMPTY_PREVIEW), [scenarioJson]);
    const routeById = useMemo(() => new Map((map.routes ?? []).map(route => [route.id, route])), [map]);
    const [tool,setTool]=useState(null);
    const [optionsOpen,setOptionsOpen]=useState(false);
    const [saving,setSaving]=useState(false);
    const [saveError,setSaveError]=useState(false);
    const [edits, setEdits] = useState(draft.current.edits ?? {});
    const [edit, setEdit] = useState(draft.current.edit ?? null);
    const settingFeedback = readState(useValue(settingFeedbackBinding),{});
    const updateRevision=useRef(settingFeedback.revision);
    useEffect(()=>{
        if(settingFeedback.revision===updateRevision.current) return;
        updateRevision.current=settingFeedback.revision;
        if(settingFeedback.applied) setEdits({});
        if(saving){
            setSaving(false);
            setSaveError(!settingFeedback.applied);
            if(settingFeedback.applied)redraw();
        }
    },[settingFeedback.revision]);
    const [input, setInput] = useState("0");
    const [compare,setCompare]=useState(false);
    const [focusId, setFocus] = useState(draft.current.edit?.id ?? null);
    const [query, setQuery]=useState("");
    const [stopFocus, setStopFocus] = useState(-1);
    const [selection, setSelection] = useState(draft.current.selection ?? null);
    const [busSelection,setBusSelection] = useState(draft.current.buses ?? []);
    const [modelSelection, setModelSelection] = useState(draft.current.models ?? null);
    const [hubEdits, setSelectedHubs] = useState(draft.current.hubs ?? null);
    const [replace, setReplace] = useState(false);
    const [discardKey,setDiscardKey] = useState(null);
    const [confirm, setConfirm] = useState(null);
    useEffect(() => {
        draft.current.selection = selection;
        draft.current.models = modelSelection;
        draft.current.buses = busSelection;
        draft.current.hubs = hubEdits;
        draft.current.edits = edits;
        draft.current.edit = edit;
    }, [selection, modelSelection, busSelection, hubEdits, edits, edit]);
    const close = useRef(null);
    const parsed = input.trim() === "" ? NaN : Number(input);
    const validCount = Number.isInteger(parsed) && parsed >= 0 && parsed <= 2147483647;
    const limit = validCount ? parsed : null;
    const ready = typeof state.status === "string" && !state.busy&&!saving;
    const previewReady = ready && !state.pendingSwap && state.status === "PreviewReady" && !!scenario.token;
    const currentSelection = !scenario.direct && selection && selection.token === scenario.token ? selection : null;
    const mode = currentSelection?.mode ?? "recommended";
    const recommended = scenario.selected ?? [];
    const previewHubs = scenario.hubs ?? [];
    const selectedHubs = hubEdits ?? previewHubs;
    const routes = map.routes ?? [];
    const extraHubs = scenario.direct ? [] : routes
        .filter(route => route.hub && !recommended.includes(route.id)).map(route => route.id);
    const comparing=compare&&previewReady;
    const routeIds = scenario.hubOnly ? routes.filter(route=>route.hub).map(route=>route.id) : comparing || mode === "all" || mode === "browse" ? routes.map(route => route.id) :
        [...extraHubs, ...recommended];
    const selectedIds = currentSelection?.ids ?? recommended;
    const hubOnly = scenario.hubOnly === true && !scenario.direct;
    const hubSelectionChanged = hubOnly && (selectedHubs.length !== previewHubs.length ||
        selectedHubs.some(id => !previewHubs.includes(id)));
    const selected = new Set(selectedIds);
    const selectedModels = modelSelection == null ? stopModels.slice(0,1) : stopModels.filter(name => modelSelection.includes(name));
    const focus = routeIds.includes(focusId) ? focusId : null;
    const existing = state.lines ?? 0;
    const removable = state.removableLines ?? existing;
    const replacing = !hubOnly && replace && removable > 0;
    const selectionKey = JSON.stringify({ token: scenario.token, routes: selectedIds, replace:replacing });
    const matched = computed.token === scenario.token && computed.replace===replacing && computed.selected?.length === selectedIds.length &&
        selectedIds.every((id, i) => id === computed.selected[i]);
    const unchanged = !currentSelection || (selectedIds.length === recommended.length &&
        selectedIds.every((id, i) => id === recommended[i]));
    const metrics = matched ? computed : unchanged ? scenario : EMPTY_PREVIEW;
    const mapScenario = useMemo(() => ({ ...metrics, selected:hubOnly&&!selectedIds.length?routes.filter(r=>r.hub).map(r=>r.id):selectedIds,
        demand:hubOnly?[]:metrics.demand??[], extent:hubOnly?[]:scenario.demand, recorded:hubOnly?0:metrics.recorded }),
        [scenario, currentSelection, metrics, hubOnly, map]);
    const summary = { old: replacing?removable:existing, count: selectedIds.length };
    const dirty=Object.keys(edits).length>0;
    const editing=edit && edit.token===scenario.token ? edit : null;
    const manualDraft=ready && state.manualDraft && !state.pendingSwap && !scenario.direct;
    const discarding=manualDraft && discardKey===selectionKey;
    useEffect(()=>{ setDiscardKey(null); },[manualDraft,selectionKey]);
    const missingBus = busSelection.some(id=>!buses.some(item=>item.id===id));
    const invalidAssets = !selectedModels.length || missingBus || (modelSelection != null && selectedModels.length !== modelSelection.length);
    const disabled = discarding || !!editing || state.pendingSwap || !validCount || limit !== scenario.limit || hubSelectionChanged ||
        !selectedIds.length || invalidAssets;
    const commitKey = JSON.stringify(edits)+"|"+selectionKey + "|" + existing + "|" + removable + "|" + JSON.stringify([selectedModels,busSelection]);
    function saveAndPlan(){
        if(!ready||state.pendingSwap||editing||!validCount)return;
        if(!dirty){redraw();return;}
        setSaving(true);setSaveError(false);setConfirm(null);
        trigger(group,"setOptions",JSON.stringify(Object.keys(edits).map(key=>({key,value:edits[key]}))));
    }
    function apply(replaceExisting) {
        setTool(null);
        setConfirm(null);
        setReplace(false);
        trigger(group, "applyPreview", JSON.stringify({ token: scenario.token, routes: selectedIds,
            stopModels: selectedModels, vehicleModels:busSelection, direct:true,
            replace:replaceExisting, existing }));
    }
    useEffect(() => {
        if (!previewReady || matched) return;
        const timer = setTimeout(() => trigger(group, "measureSelection", selectionKey), 160);
        return () => clearTimeout(timer);
    }, [selectionKey, previewReady, matched]);
    useEffect(() => { setConfirm(null); }, [commitKey, previewReady]);
    useEffect(() => { close.current?.focus?.(); }, []);
    useEffect(() => {
        setCompare(false);setOptionsOpen(false);
        if (scenario.token) setInput(String(scenario.limit ?? 0));
        if (edit && edit.token!==scenario.token) { setEdit(null); setStopFocus(-1); }
        setQuery("");
        if (!scenario.token) {
            draft.current.expand=null;
            setFocus(null);
            setStopFocus(-1);
        }
        if (scenario.token && draft.current.expand && draft.current.expand.token !== scenario.token) {
            const ids = draft.current.expand.ids.filter(id => routeById.has(id));
            setSelection({ token: scenario.token, mode:"browse", ids });
            draft.current.expand = null;
        }
        if (!scenario.token || scenario.direct) { setReplace(false); setSelection(null); }

    }, [scenario.token]);

    function startEdit(next) {
        if(!next) draft.current.expand=null;
        setEdit(next && {...next,token:scenario.token});
        setStopFocus(-1);
    }
    function saveEdit(indices) {
        if(!editing||!previewReady) return;
        draft.current.expand={token:scenario.token,ids:selectedIds};
        trigger(group,"editRoute",JSON.stringify({token:scenario.token,id:editing.id,indices}));
    }
    function chooseCount(count) {
        setOptionsOpen(false);
        setInput(String(count));
        if (previewReady && count !== scenario.limit) {
            setSelection(null);
            setReplace(false);
            trigger(group, "previewCount", count);
        }
    }

    function chooseRoute(id) {
        if (editing) return;
        setOptionsOpen(false);
        setTool(null);
        setFocus(id);
        setStopFocus(-1);
    }

    function pickMapRoute(id,stop){
        if(id==null){chooseRoute(null);return;}
        if(editing || !routeIds.includes(id)) return;
        setQuery("");
        chooseRoute(id);
        setStopFocus(stop);
        // Gameface updates layout after the current event dispatch.
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            const row=document.querySelector('[data-dbl-route="'+id+'"]');
            const list=document.querySelector(".dbl-side .dbl-sidebar-scroll");
            if(row&&list) list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-6;
        }));
    }

    function chooseMode(next) {
        setOptionsOpen(false);
        const ids = next === "all" ? (map.routes ?? []).map(route => route.id) : scenario.selected;
        setSelection({ token: scenario.token, mode: next, ids });
    }

    function toggleRoute(id) {
        const ids = routeIds.filter(route => route === id ? !selected.has(route) : selected.has(route));
        setSelection({ token: scenario.token, mode:comparing?"browse":mode, ids });
    }

    function escape(event) {
        if(event.key==="Tab"){
            const panel=close.current?.parentElement?.parentElement;
            if(!panel)return;
            const nodes=Array.from(panel.querySelectorAll("button,input,[tabindex]")).filter(e=>!e.disabled&&e.tabIndex>=0&&e.getBoundingClientRect().width>0);
            const from=nodes.indexOf(document.activeElement);
            if(nodes.length&&(from<0||(!event.shiftKey&&from===nodes.length-1)||(event.shiftKey&&from===0))){
                event.preventDefault();event.stopPropagation();nodes[event.shiftKey?nodes.length-1:0].focus?.();
            }
            return;
        }
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (confirm) setConfirm(null);
        else if (discarding) setDiscardKey(null);
        else if (tool) setTool(null);
        else if(editing) startEdit(null);
        else if(optionsOpen)setOptionsOpen(false);
        else if(focus!=null)chooseRoute(null);
        else if(comparing) {chooseRoute(null);setCompare(false);}
        else onClose();
    }

    useEffect(()=>{
        // When a clicked element disappears, focus returns to body and the overlay cannot see Esc.
        function lost(e){
            if((!document.activeElement||document.activeElement===document.body)&&!e.defaultPrevented)escape(e);
        }
        window.addEventListener("keydown",lost);
        return ()=>window.removeEventListener("keydown",lost);
    });
    useEffect(()=>{
        if(!editing || tool)return;
        const frame=requestAnimationFrame(()=>{
            const order=document.querySelector(".dbl-side .dbl-order");
            const first=order&&Array.from(order.querySelectorAll("button")).find(el=>!el.disabled);
            first?.focus?.();
            const parent=document.querySelector(".dbl-side .dbl-sidebar-scroll");
            if(parent&&order)parent.scrollTop+=order.getBoundingClientRect().top-parent.getBoundingClientRect().top-8;
        });
        return ()=>cancelAnimationFrame(frame);
    },[editing?.id,tool]);
    const tools = [
        ["networkHome","networkHome"],["moreSettings","planTool"],["diagnostics","serviceTab"],
        ["maintenance","autoTab"],["report","report"],["toolsMore","toolsMore"],["guide","guideTool"]
    ];
    const moreTools = [
        ["hubChoices","hubTool","toolsHub"],
        ...(previewReady?[["stopModels","styleTool","toolsStyle"],["vehicleModels","vehicleModels","vehicleScope"]]:[]),
        ...(state.coverageVerified?[["details","briefDetails","toolsCoverage"]]:[]),
        ["cleanup","cleanup","toolsClean"]
    ];
    const activeTool = [...tools,...moreTools].some(item=>item[0]===tool) ? tool : null;
    const showMetrics = !!scenario.token && (previewReady || scenario.direct);
    const changeNeeded = previewReady && validCount && limit !== scenario.limit;
    const redraw = () => {
        setFocus(null);
        setStopFocus(-1);
        setTool(null);
        draft.current.expand = null;
        trigger(group,"preview",limit);
    };
    const canPlanHub = ready && !state.pendingSwap && !editing && selectedHubs.length>0;
    const redrawHubs = () => {
        if(!canPlanHub)return;
        setTool(null);setFocus(null);setStopFocus(-1);setReplace(false);
        draft.current.expand = null;
        trigger(group,"previewHubs",JSON.stringify({limit:0,hubs:selectedHubs}));
    };
    const modeButton = (key, label, full, pressed, action) => h("button", {
        type:"button", key, className:"dbl-segment", "aria-label":full, "aria-pressed":pressed, onClick:action
    }, buttonLabel(label));
    const toolBody = activeTool==="toolsMore"?
        h("div",{className:"dbl-tool-list"},["toolPlanning","toolCity"].map((group,index)=>
            h("section",{className:"dbl-tool-group",key:group},
                h("h4",null,text(group)),
                moreTools.filter(([id])=>(id==="cleanup")===!!index).map(([id,label,hint])=>
                    h("button",{key:id,type:"button","aria-label":text(label),className:"dbl-more-row"+(id==="cleanup"?" dbl-clean-row":""),
                        onClick:()=>setTool(id)},h("div",null,h("strong",null,text(label)),h("span",null,text(hint))),
                        h("i",{"aria-hidden":true},"›")))))) :
        activeTool==="hubChoices"?
        h(AssetChoices,{text,title:"hubPrompt",description:"hubSeparate",empty:"noHubs",
            items:hubChoices.map(hub=>({id:hub.id,type:text(hub.kind),name:hub.name||text(hub.kind),detail:"("+hub.x+", "+hub.z+")",
                label:text(hub.kind)+(hub.name?" · "+hub.name:"")+" ("+hub.x+", "+hub.z+")"})),
            chosen:selectedHubs,onChange:setSelectedHubs,busy:false,locate:id=>{trigger(group,"locateHub",id);onClose();},
            actions:h("div",{className:"dbl-hub-start"},h(Action,{tone:"primary",disabled:!canPlanHub,onClick:redrawHubs},text("hubPreviewAction")),
                h("p",{className:"dbl-note"},text(state.pendingSwap?"hubSwapWait":!ready?"hubWait":!selectedHubs.length?"hubSelectFirst":
                    scenario.token?"hubDraftNotice":"hubSeparate")))},
            (map.hubResults??[]).filter(result=>result.status!=="hubRouteReady").map(result=>
                h("p",{key:result.id,className:"dbl-note"},(result.name?result.name+" · ":"")+text(result.status)))) :
        activeTool==="vehicleModels"?h(AssetChoices,{text,title:"vehicleModels",description:"vehicleScope",empty:"vehicleEmpty",
            busy:!ready,chosen:busSelection,onChange:setBusSelection,items:buses.map(({id,name})=>({id,vehicle:true,
                name:localization.translate("Assets.NAME["+name+"]",name)}))},
            h(Action,{disabled:!ready||!busSelection.length,onClick:()=>setBusSelection([])},text("vehicleAuto"))) :
        activeTool==="stopModels"?h(AssetChoices,{text,title:"stylePrompt",description:"styleScope",empty:"styleNone",
            busy:!ready,chosen:selectedModels,onChange:setModelSelection,items:catalogue.map(({name,icon,width})=>({id:name,
                icon:/^(coui|thumbnail):\/\//i.test(icon||"")?icon:null,detail:width?fill(text("footprint"),{n:width}):null,
                name:localization.translate("Assets.NAME["+name+"]",name==="StopSign"?text("signFallback"):name==="Shelter"?text("roofFallback"):name)}))}) :
        activeTool === "moreSettings" ? h(Settings,{text,metrics,state,busy:state.busy||saving||state.pendingSwap||!!editing,edits,setEdits}) :
        activeTool === "maintenance" ? h(Automation,{text,state,busy:state.busy||state.pendingSwap,inspect:r=>{setReportLine({id:r.key+"/"+r.version,section:"actions"});setTool("diagnostics");}}) :
        activeTool === "diagnostics" ? h(FleetMonitor,{text,busy:state.busy,trialPending:state.pendingSwap,canLocate:onClose,drafts,initial:reportLine,goPending:()=>setTool("maintenance")}) :
        activeTool==="report"?h(OperationsReport,{text,inspect:r=>{setReportLine(r.key+"/"+r.version);setTool("diagnostics");}}):
        activeTool === "details" ? h(ResultDetails,{state,text}) :
        activeTool === "guide" ? h(HelpCenter,{text}) :
        activeTool === "cleanup" ? h(Cleanup,{state,text}) : null;
    const info = h("section",{className:"dbl-collection"},
        h("div",{className:"dbl-between"},h("span",null,text("records")),
            h("span",{className:"dbl-muted"},fill(text("collection"),{minutes:state.collectedGameMinutes ?? 0}))),
        h("strong",{className:"dbl-number"},text.number(state.collectedTrips ?? 0)),
        h("p",{className:"dbl-note"},text("rolling")));
    const manualPreview=manualDraft && (discarding ?
        h("section",{className:"dbl-draft-card",role:"alert"},
            h("p",{className:"dbl-route-warning"},text("discardHint")),
            h("div",{className:"dbl-inline"},
                h(Action,{onClick:()=>setDiscardKey(null)},text("keepPreview")),
                h(Action,{tone:"danger",onClick:()=>{
                    setDiscardKey(null);
                    trigger(group,"discardPreview",scenario.token??0);
                }},text("confirmDiscard")))) :
        h("div",{className:"dbl-between"},
            h("span",{className:"dbl-muted"},text("manualDraft")),
            h("button",{type:"button",className:"dbl-text-action",onClick:()=>{
                setConfirm(null);
                setDiscardKey(selectionKey);
            }},buttonLabel(text("discardPreview")))));
    const controls = comparing||editing||state.pendingSwap ? null : h("section", {className:"dbl-controls"},
        h("div",{className:"dbl-between"},
            h("h3",null,text("routeLimit")),
            previewReady && !hubSelectionChanged && h("button",{className:"dbl-text-action",type:"button",disabled:!validCount || !ready,
                "aria-label":text("refreshPreview"),onClick:dirty?saveAndPlan:redraw},buttonLabel(text(dirty?"saveAndPlan":"adjust")))),
        h("div",{className:"dbl-limit-row"},
            h("div",{className:"dbl-segments dbl-limits"},
                [0,10,20,30].map(count=>h("button",{key:count,type:"button",className:"dbl-segment",disabled:!ready,
                    "aria-label":count ? fill(text("routeCount"),{count}) : text("allAvailable"),
                    "aria-pressed":limit===count,onClick:()=>chooseCount(count)},buttonLabel(count ? String(count) : text("unlimited"))))),
            h("input", { type: "text", inputMode: "numeric", className: "dbl-value", value: input === "0" ? "" : input, placeholder:text("custom"), disabled: !ready,
                                "aria-label": text("lineLimit"), onInput: event => setInput(event.currentTarget.value.normalize("NFKC") || "0"),
                                onChange: event => setInput(event.currentTarget.value.normalize("NFKC") || "0"), onKeyDown: event => {
                                    if (event.key === "Enter" && validCount) {
                                        event.preventDefault();
                                        chooseCount(limit);
                                    }
                                } }),
            changeNeeded && h("button",{type:"button",className:"dbl-update","aria-label":text("updatePreview"),
                onClick:()=>chooseCount(limit)},buttonLabel(text("applyCount")))),
        !validCount && h("p",{className:"dbl-route-warning"},text("invalidLimit")),
        previewReady && h("div",{className:"dbl-segments dbl-mode"},
            modeButton("recommended",text("restoreChoice"),text("recommendedOnly"),mode==="recommended" && unchanged,()=>chooseMode("recommended")),
            modeButton("all",text("pickAll"),text("unfilteredRoutes"),mode==="all" && selectedIds.length===routes.length,()=>chooseMode("all"))),
        previewReady && h("div",{className:"dbl-between dbl-aux"},
            state.canExpand && h("button",{type:"button",className:"dbl-text-action",disabled:hubSelectionChanged,
                "aria-label":text("moreRoutes"),onClick:()=>{draft.current.expand={token:scenario.token,ids:selectedIds};
                trigger(group,"moreRoutes",scenario.token);}},buttonLabel("+ "+text("searchMore"))),
            state.canExpand === false && h("span",{className:"dbl-muted"},text("noMore")),
            h("button",{type:"button",className:"dbl-text-action dbl-reset","aria-label":text("resetPicks"),
                onClick:()=>{setOptionsOpen(false);setSelection({token:scenario.token,mode:"browse",ids:[]});}},buttonLabel(text("clearPicks")))),
        !scenario.token && !activeTool && h("button",{type:"button",className:"dbl-text-action",
            onClick:()=>setTool("hubChoices")},buttonLabel(text("hubTool"))));
    const caution = !validCount ? "invalidLimit" : hubSelectionChanged ? "hubsChanged" :
        !selectedIds.length ? "zeroPicks" : missingBus ? "vehicleEmpty" : invalidAssets ? (stopModels.length ? "noModel" : "styleNone") : null;
    const confirming = replacing && confirm === commitKey;
    const showPlan=previewReady&&!state.pendingSwap&&!editing;
    const expansion=optionsOpen&&!editing&&!comparing;
    const footer = h("div",{className:"dbl-commit"},
        previewReady&&manualDraft&&!expansion&&!editing&&!dirty&&manualPreview,
        showPlan && !discarding && !confirming && removable>0 && h("div",{className:"dbl-segments dbl-method"},
            modeButton("append",text("keepOld"),text("appendMode"),!replacing,()=>{setReplace(false);setConfirm(null);}),
            modeButton("replace",text("replaceOld"),text("replaceMode"),replacing,()=>{setReplace(true);setConfirm(null);})),
        showPlan && replacing && state.protectedLines>0 && h("p",{className:"dbl-append-note"},
            fill(text("protectedCount"),{count:state.protectedLines})),
        showPlan && caution && h("p",{className:"dbl-route-warning"},text(caution)),
        showPlan && confirming && h("p",{className:"dbl-route-warning"},fill(text("replaceHint"),summary)),
        showPlan && !discarding && existing>0 && !replacing && !caution && h("p",{className:"dbl-append-note"},fill(text("appendBrief"),summary)),
        saveError&&h("p",{className:"dbl-route-warning",role:"alert"},text("saveFailed")),
        dirty&&!editing&&!state.pendingSwap&&!state.busy&&!confirming&&h("div",{className:"dbl-pending"},
            h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool("moreSettings")},buttonLabel(text("notApplied"))),
            h(Action,{tone:"primary",disabled:saving||!validCount,onClick:saveAndPlan},text("saveAndPlan"))),
        state.pendingSwap ? h(SwapReview,{state,text,embedded:activeTool==="maintenance"||activeTool==="diagnostics"}) :
        editing && !state.busy ? h("div",{className:"dbl-between"},
            h("span",{className:"dbl-route-warning"},fill(text("pendingEdit"),{id:editing.id+1})),
            h(Action,{onClick:()=>startEdit(null)},text("cancel"))) :
        state.busy ? (state.canCancel ? h(Action,{onClick:()=>trigger(group,"cancelPlan")},text("cancelPlan")) :
            h("p",{className:"dbl-note"},text("loading"))) :
        !previewReady || hubSelectionChanged ? dirty ? null : h(Action,{tone:"primary",disabled:discarding||!validCount||!ready,onClick:redraw},
            text(scenario.token ? "refreshPreview" : "preview")) :
        confirming ? h("div",{className:"dbl-confirm"},
            h(Action,{onClick:()=>setConfirm(null)},text("cancel")),
            h(Action,{tone:"danger",disabled,onClick:()=>apply(true)},fill(text("yesReplace"),summary))) :
        h(Action,{tone:dirty?"secondary":replacing?"danger":"primary",disabled,onClick:()=>replacing?setConfirm(commitKey):apply(false)},
            dirty?fill(text(replacing?"originalReplace":"originalPlan"),summary):replacing ? text("reviewReplace") : fill(text("applyDirect"),summary)));
    const hubFooter=h("div",{className:"dbl-commit"},
        invalidAssets&&h("p",{className:"dbl-route-warning"},text(caution||"noModel")),
        hubSelectionChanged&&h("p",{className:"dbl-note"},text("hubsChanged")),
        h(Action,{tone:"primary",disabled:state.busy||state.pendingSwap||hubSelectionChanged||!selectedIds.length||
            invalidAssets,onClick:()=>apply(false)},fill(text("hubBuildAction"),{n:selectedIds.length})));
    const lineList=h(PreviewRoutes,{scenario,ids:routeIds,selected,onToggle:previewReady?toggleRoute:null,
        metrics,editing,comparing,onEdit:startEdit,save:saveEdit,query,setQuery,pinned:previewReady,
        routeById,focus,onFocus:chooseRoute,stopFocus,onStopFocus:setStopFocus,text,
        notes:hubOnly?h("div",{className:"dbl-hub-notes"},
            !routeIds.length&&h("p",null,text("hubNoRoutes")),
            (map.hubResults??[]).filter(r=>r.status!=="hubRouteReady").map(r=>
                h("p",{key:r.id},(r.name?r.name+" · ":"")+text(r.status)))):null});
    const percent=metrics.recorded>0?100*metrics.covered/metrics.recorded:metrics.weighted;
    const contents = h("div", { className: "dbl-planner-overlay", onMouseDown: stopPropagation,
        onMouseUp: stopPropagation, onWheel: stopPropagation, onKeyDown: escape },
        h("section", { className: "dbl-planner-window", role: "dialog", "aria-modal": true, "aria-label": text("previewHeading") },
            h("header", { className: "dbl-header dbl-window-header" },
                h(TransitMark), h("h2", null, text("previewHeading")),
                h(Operations,{state,text,lang}),
                h("strong", { className: "dbl-active-line-count", "aria-live": "polite" },
                    previewReady && !state.lines ? fill(text("draftCount"),{count:selectedIds.length}) :
                        fill(text("activeLineCount"), { count: state.lines ?? 0 })),
                h("button", { ref: close, type: "button", className: "dbl-close", "aria-label": text("close"), onClick: onClose },
                    h("span", { className: "dbl-close-line dbl-close-line--forward", "aria-hidden": true }),
                    h("span", { className: "dbl-close-line dbl-close-line--back", "aria-hidden": true }))),
            h("div",{className:"dbl-tools"},
                tools.map(([id,short])=>{
                    const home=id==="networkHome";
                    const active=home?!activeTool:activeTool===id||id==="toolsMore"&&moreTools.some(item=>item[0]===activeTool);
                    return h("button",{type:"button",key:id,
                        className:"dbl-tool dbl-nav-"+id+(id==="cleanup"?" dbl-tool--danger":""),
                        onClick:()=>{setConfirm(null);setDiscardKey(null);if(home)setOptionsOpen(false);setTool(home||activeTool===id?null:id);},
                        "aria-label":text(short),"aria-expanded":active},buttonLabel(text(short)+(id==="moreSettings"&&dirty?" *":"")));
                })),
            state.notice && h("div",{className:"dbl-notice",role:"status"},state.notice),
            state.busy && h("div",{className:"dbl-progress",role:"progressbar","aria-valuenow":Math.round((state.progress??0)*100)},
                h("div",{className:"dbl-progress-fill",style:{width:Math.round((state.progress??0)*100)+"%"}})),
            h("div", { className: "dbl-workspace"+(["diagnostics","report","cleanup","maintenance","guide","details","toolsMore","hubChoices"].includes(activeTool)?" dbl-work-ops":"")+(activeTool?" dbl-working":"")+(activeTool==="moreSettings"?" dbl-work-studio"+(!map.roads?.length?" dbl-empty-city":""):"") },
                h("div",{className:"dbl-map-column"},
                    h("div",{className:"dbl-map-stage"+(activeTool?" dbl-with-tool":"")},
                        h(MapView, { map, cameraX:state.cameraRightX, cameraZ:state.cameraRightZ, scenario:mapScenario,
                            routeById, focus, stopFocus, text, busy:state.busy,onPick:pickMapRoute,editing,noTrips:!state.collectedTrips,drawer:(activeTool??"")+(comparing?"-compare":"") }),
                        activeTool && h("section",{className:"dbl-drawer",key:activeTool},
                            h("div",{className:"dbl-drawer-head"},
                                h("h3",null,text(activeTool)),
                                h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool(null)},buttonLabel(text("backMap")))),
                            activeTool==="diagnostics" || activeTool==="moreSettings" ? toolBody : h(PlannerSidebar,{drawer:true,text},toolBody))),
                    null),
                h("div",{className:"dbl-side"+(comparing?" dbl-compare":"")},
                    previewReady&&!editing&&h("div",{className:"dbl-asset-shortcuts"},
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":activeTool==="stopModels",
                            onClick:()=>setTool("stopModels")},buttonLabel(text("styleTool")+" · "+selectedModels.length)),
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":activeTool==="vehicleModels",
                            onClick:()=>setTool("vehicleModels")},buttonLabel(text("vehicleModels")+" · "+(busSelection.length||text("vehicleAuto"))))),
                    hubOnly&&h("div",{className:"dbl-hub-summary"},
                        h("strong",null,text("hubPreviewHeading")),
                        h("div",{className:"dbl-inline"},
                            h(Action,{onClick:()=>setTool("hubChoices")},text("hubEditTerminals")),
                            h(Action,{disabled:!ready||state.pendingSwap,onClick:redraw},text("hubRegular")))),
                    !hubOnly&&previewReady&&!editing&&h("div",{className:"dbl-compare-head"},
                        h("div",{className:"dbl-plan-caption"},
                            h("strong",{title:text("walkEstimate")},(Number.isFinite(percent)?text.number(percent,1)+"%":"…")+"  "+text(metrics.recorded>0?"reachShort":"weightedRate")),
                            h("span",null,fill(text("selectionCount"),{n:selectedIds.length,total:routeIds.length}))),
                        !comparing&&h("button",{type:"button",className:"dbl-preset","aria-expanded":expansion,
                            onClick:()=>setOptionsOpen(!expansion)},buttonLabel(text(expansion?"goList":"adjustRoutes"))),
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":comparing,
                            onClick:()=>{setQuery("");chooseRoute(null);setCompare(!comparing);}},buttonLabel(text(comparing?"closeCompare":"compare")))),
                    (hubOnly||previewReady&&!expansion)?lineList:h(PlannerSidebar, { text, resetKey:String(scenario.token)+comparing+expansion },
                        state.busy && state.demandPairsToCheck>0 && h("p",{className:"dbl-note"},fill(text("demandProgress"),{
                            checked:state.checkedDemandPairs??0,total:state.demandPairsToCheck})),
                        (state.status==="Complete"||state.status==="LimitedNetwork") && state.requestedLines>0 &&
                            h("p",{className:"dbl-note"},fill(text("requestedResult"),{count:state.requestedLines,active:existing})),
                    state.interruptedLines > 0 && h("p", { className: "dbl-route-warning" },
                        fill(text("interruptedLines"), { count: state.interruptedLines })),
                    state.recalculatingLines > 0 && h("p", { className: "dbl-note" },
                        fill(text("recalculatingLines"), { count: state.recalculatingLines })),
                        manualPreview,
                        comparing?null:showMetrics ? h(PlanCoverage,{scenario:metrics,text,total:routes.length,picked:selectedIds.length,
                            showFleet:matched||scenario.direct}) : info,
                        controls,
                        !previewReady&&lineList),
                    hubOnly ? hubFooter : footer))));
    return window.ReactDOM?.createPortal ? window.ReactDOM.createPortal(contents, document.body) : contents;
}

function PlannerDock() {
    const available = useValue(availableBinding);
    const locale = useValue(localeBinding);
    const [open, setOpen] = useState(false);
    const cityEpoch=readState(useValue(stateBinding),{}).cityEpoch;
    const draft=useMemo(()=>({current:{}}),[available,cityEpoch]);
    useEffect(() => {
        if (!available) { setOpen(false); draft.current = {}; }
        if (!available || !open) return;
        trigger(group, "watch", true);
        return () => trigger(group, "watch", false);
    }, [available, open]);

    if (!available) return null;
    const lang = /^zh-(hant|tw|hk|mo)/i.test(locale) ? 1 : /^zh/i.test(locale) ? 0 :
        /^de/i.test(locale) ? 3 : /^ru/i.test(locale) ? 4 : /^ko/i.test(locale) ? 5 : /^ja/i.test(locale) ? 6 : /^pt/i.test(locale) ? 7 : 2;
    const text = key => copy[key]?.[lang] ?? key;
    const displayLocale = ["zh-CN", "zh-TW", "en-US", "de-DE", "ru-RU", "ko-KR", "ja-JP", "pt-BR"][lang];
    // Each player-facing value follows the selected game language. Keep editable settings ungrouped.
    text.number = (value, digits) => value.toLocaleString(displayLocale, digits === undefined
        ? { maximumFractionDigits: 2 }
        : { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return h("div", { className: "dbl-dock" },
        h("button", {
            type: "button", className: "dbl-launcher", "aria-expanded": open,
            onMouseDown: stopPropagation, onClick: () => setOpen(!open)
        }, h("span", { className: "dbl-launcher-mark", "aria-hidden": true }), buttonLabel(text("title"))),
        open && h(PlannerPanel, { key:cityEpoch??0, draft, onClose: () => {
            setOpen(false);requestAnimationFrame(()=>document.querySelector(".dbl-launcher")?.focus?.());
        }, text, lang })
    );
}

export const hasCSS = true;
export default function register(registry) {
    try { registry.append("GameTopLeft", PlannerDock); }
    catch (error) { console.error("Demand Bus Lines UI registration failed", error); }
}
