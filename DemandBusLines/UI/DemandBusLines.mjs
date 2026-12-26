/*
 * Cities: Skylines II UI Module
 * Id: DemandBusLines
 * Author: 侯安侯安
 * Version: 0.11.28
 * Dependencies:
 */

const { createElement: h, useEffect, useMemo, useRef, useState } = window.React;
const { bindValue, trigger, useValue } = window["cs2/api"];
const { useLocalization } = window["cs2/l10n"];
const MOD_NAME="Demand-Driven Bus Lines";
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
const liveTravelBinding = bindValue(group,"liveTravel","{}");
const automationBinding = bindValue(group, "automation", "{}");

// Language order: Simplified Chinese, Traditional Chinese, English, German, Russian, Korean, Japanese, Brazilian Portuguese.
// Development drafts may use English as a fallback. Release checks require every locale.
const copyFallback = {
};

const copy = {
    swapKeepBroken: ["部分新线无法运营，或已没有新线，暂不能保留新网。你可以恢复原线路。","部分新路線無法營運，或已無新路線，暫時無法保留新網。你可以恢復原路線。","Some new routes cannot run, or no new routes remain. You cannot keep the new network now, but you can restore the original routes.","Es sind keine neuen Linien vorhanden oder mindestens eine neue Linie ist nicht betriebsbereit. Sie können die neuen Linien noch nicht übernehmen, aber die bisherigen wiederherstellen.","Некоторые новые линии не могут работать или новых линий не осталось. Пока их нельзя оставить. Можно восстановить прежние линии.","새 노선이 없거나 운행할 수 없는 새 노선이 있어 아직 유지할 수 없습니다. 기존 노선을 복원할 수 있습니다.","運行できない新路線があるか、新路線が1本も残っていないため、今は新しい路線網を採用できません。元の路線に戻すことはできます。","Algumas linhas novas não podem operar ou não restam linhas novas. Não é possível manter a nova rede agora. Você pode restaurar as linhas anteriores."],
    swapKeepRouting: ["新线还在寻路。等寻路完成后再保留，也可以恢复原线路。","新路線仍在尋路。等尋路完成後再保留，也可以恢復原路線。","The game is still calculating the new routes. Wait for it to finish before keeping them, or restore the original routes.","Die Fahrwege der neuen Linien werden noch berechnet. Warten Sie mit der Übernahme oder stellen Sie die bisherigen Linien wieder her.","Пути новых линий ещё рассчитываются. Дождитесь окончания расчёта или восстановите прежние линии.","새 노선의 경로를 계산하고 있습니다. 계산이 끝난 후 확정하거나 기존 노선으로 복원하세요.","新路線の経路を計算中です。計算が終わってから確定するか、元の路線に戻してください。","O jogo ainda está calculando os trajetos das novas linhas. Aguarde para confirmá-las ou restaure as linhas anteriores."],
    gapRecommendations: ["自动推荐 · {n} 条补缺口候选","自動推薦 · {n} 條可增加直達涵蓋率的候選路線","Automatic recommendations · {n} gap-filling routes","Automatisch vorgeschlagene Linien für Versorgungslücken · {n}","Автоподбор линий для поездок без прямого сообщения · {n}","자동 추천 · 미충족 통행 수요를 보완할 후보 노선 {n}개","直通で移動できない区間への自動提案・{n}路線","Sugestões automáticas · {n} linhas candidatas para suprir lacunas"],
    pendingLineChange: ["线路变更待处理","路線變更待處理","Pending route change","Linienänderung ausstehend","Ожидается решение об изменении линии","노선 변경 대기 중","路線変更の確認待ち","Alteração de linha pendente"],
    pendingTrialDecision: ["试运行待决定","試營運待決定","Trial awaiting a decision","Entscheidung zum Testbetrieb ausstehend","Нужно принять решение по пробной эксплуатации","시험 운행 결과 결정 대기 중","試験運行の判断待ち","Teste aguardando decisão"],
    withdrawInReview: ["可在线路增减页核对替代线路并确认撤线。","可在路線增減頁核對替代路線並確認撤線。","Review the replacement and confirm withdrawal under Add or remove lines.","Prüfen Sie unter „Linien hinzufügen oder entfernen“ die Ersatzlinie und bestätigen Sie dort die Linienlöschung.","В разделе «Добавление и снятие линий» проверьте замену и подтвердите закрытие линии.","‘노선 증감’에서 대체 노선을 확인하고 노선 폐지를 확정하세요.","「路線の増減」で代替路線を確認し、廃止を確定してください。","Em “Adicionar e remover linhas”, confira a linha substituta e confirme a remoção."],
    planAppend: ["添加所选线路","加入所選路線","Add selected routes","Ausgewählte Linien hinzufügen","Добавить выбранные линии","선택한 노선 추가","選択した路線を追加","Adicionar linhas selecionadas"],
    previewNaming: ["本次新线路命名","本次新路線命名","Naming for this build","Namen für neue Linien","Названия новых линий","새 노선 이름 지정 방식","今回の路線名の付け方","Nomes das novas linhas"],
    rebuildReviewBlocked: ["未能核对重建范围。请检查所选线路，等覆盖对比完成后再试。","未能核對重建範圍。請檢查所選路線，等涵蓋對比完成後再試。","Rebuild scope could not be reviewed. Check the selected lines and retry after the coverage comparison finishes.","Der Umfang der Neuplanung konnte nicht geprüft werden. Prüfen Sie die Auswahl und versuchen Sie es nach dem Vergleich der Abdeckung erneut.","Не удалось проверить, что будет заменено. Проверьте выбранные линии и повторите попытку после сравнения охвата.","교체 범위를 확인할 수 없습니다. 선택한 노선을 확인하고 수요 충족률 비교가 끝나면 다시 시도하세요.","置き換える範囲を確認できません。選択した路線を確認し、カバー率の比較が終わってからもう一度お試しください。","Não foi possível verificar o que será substituído. Confira as linhas selecionadas e tente de novo após a comparação de cobertura."],
    rebuildConfirmBlocked: ["重建预览或确认范围已变化，请重新核对后确认。","重建預覽或確認範圍已變更，請重新核對後確認。","The rebuild preview or approved scope changed. Review the scope again.","Vorschau oder Umfang der Ersetzung haben sich geändert. Prüfen Sie die Änderungen und bestätigen Sie erneut.","Предпросмотр или состав заменяемых объектов изменился. Проверьте изменения и подтвердите их ещё раз.","미리보기 또는 교체 범위가 변경되었습니다. 다시 검토한 후 확정하세요.","プレビューまたは置き換えの範囲が変わりました。内容をもう一度確認してから確定してください。","A prévia ou o conjunto de linhas e pontos a substituir mudou. Confira e confirme novamente."],
    appendConfirmBlocked: ["追加预览或选线已变化，请等覆盖对比更新后再确认。","追加預覽或選線已變更，請等涵蓋對比更新後再確認。","The addition preview or selection changed. Wait for the updated coverage comparison, then confirm again.","Vorschau oder Linienauswahl haben sich geändert. Warten Sie auf den neuen Vergleich der Abdeckung und bestätigen Sie erneut.","Предпросмотр или выбор линий изменился. Дождитесь обновления сравнения охвата и подтвердите добавление ещё раз.","추가할 노선의 미리보기 또는 선택이 변경되었습니다. 수요 충족률 비교가 갱신되면 다시 확정하세요.","追加する路線のプレビューまたは選択内容が変わりました。カバー率の比較が更新されてから、もう一度確定してください。","A prévia ou a seleção de linhas mudou. Aguarde a atualização da comparação de cobertura e confirme de novo."],
    buildPreviewBlocked: ["预览已失效或有线路待确认，请检查当前规划。","預覽已失效或有路線待確認，請檢查目前規劃。","The build preview expired or other lines are awaiting a decision. Review the current preview and retry.","Die Vorschau ist abgelaufen oder für andere Linien steht noch eine Entscheidung aus. Prüfen Sie die aktuelle Planung.","Предпросмотр устарел или по другим линиям ещё нужно принять решение. Проверьте текущий план и повторите попытку.","미리보기가 만료되었거나 결정을 기다리는 노선이 있습니다. 현재 계획을 확인하세요.","プレビューの期限が切れたか、確認待ちの路線があります。現在の計画を確認してください。","A prévia expirou ou há linhas aguardando uma decisão. Confira o plano atual."],
    buildNameBlocked: ["有候选线路无法取得道路名，请检查预览里的命名提示。","有候選路線無法取得道路名稱，請檢查預覽裡的命名提示。","Some selected candidates have no usable road name. Check the naming information in the preview.","Für einige Vorschläge fehlen Straßennamen. Beachten Sie die Hinweise zur Benennung in der Vorschau.","Для некоторых предложенных линий нет подходящих названий улиц. Проверьте подсказки в предпросмотре.","일부 후보 노선에 사용할 도로명이 없습니다. 미리보기에서 이름 지정 안내를 확인하세요.","道路名を取得できない候補があります。プレビューで路線名に関する案内を確認してください。","Faltam nomes de vias para algumas linhas sugeridas. Confira os avisos sobre os nomes na prévia."],
    trialDecisionBlocked: ["待确认的线路已变化，请查看当前试运行。","待確認的路線已變更，請查看目前試營運。","The pending lines changed. Review the current trial.","Die betroffenen Linien haben sich geändert. Prüfen Sie den aktuellen Testbetrieb.","Состав линий изменился. Проверьте текущую пробную эксплуатацию.","확정할 노선이 변경되었습니다. 현재 시험 운행을 확인하세요.","確認待ちの路線が変わりました。現在の試験運行を確認してください。","As linhas que aguardavam decisão mudaram. Confira o teste atual."],
    buildAssetsBlocked: ["预览或所选资产已变化。请检查站牌和车型后再确认。","預覽或所選資產已變更。請檢查站牌和車型後再確認。","The preview or asset selection changed. Check stops and vehicle models before confirming.","Die Vorschau oder die Asset-Auswahl hat sich geändert. Prüfen Sie vor der Bestätigung die Haltestellen und Busmodelle.","Предпросмотр или выбор объектов изменился. Перед подтверждением проверьте остановки и модели автобусов.","미리보기 또는 선택한 에셋이 변경되었습니다. 정류장과 버스 모델을 확인한 후 확정하세요.","プレビューまたは選択したアセットが変わりました。停留所とバスの車種を確認してから確定してください。","A prévia ou a seleção de recursos mudou. Confira os pontos de ônibus e os modelos de ônibus antes de confirmar."],
    restoreDispatchBlocked: ["无法恢复自动调车，请检查线路保护、配车策略和线路归属。","無法恢復自動調車，請檢查路線保護、配車策略和路線歸屬。","Automatic dispatch could not be restored. Check line protection, fleet policies and line ownership.","Die automatische Zuteilung konnte nicht wieder aktiviert werden. Prüfen Sie den Linienschutz, die Flotteneinstellungen und wer die Linie verwaltet.","Не удалось вернуть автоматический выпуск автобусов. Проверьте защиту линии, правила выпуска и кто управляет линией.","자동 배차를 복원할 수 없습니다. 노선 보호 설정, 배차 정책 및 노선 관리 주체를 확인하세요.","自動配車に戻せません。路線の保護設定、配車方針、路線の管理元を確認してください。","Não foi possível restaurar a frota automática. Confira a proteção da linha, as regras da frota e quem gerencia a linha."],
    reviewInvalid: ["请填入范围内的整数，再保存评估条件。","請填入範圍內的整數，再儲存評估條件。","Enter whole numbers within the displayed ranges to save.","Geben Sie zum Speichern ganze Zahlen innerhalb der angegebenen Bereiche ein.","Для сохранения введите целые числа в указанных пределах.","표시된 범위 안의 정수를 입력한 후 평가 기준을 저장하세요.","表示された範囲の整数を入力してから保存してください。","Para salvar, insira números inteiros dentro dos limites indicados."],
    reviewCurrentTrial: ["查看试运行决定","查看試營運決定","Review the trial decision","Entscheidung zum Testbetrieb prüfen","Рассмотреть итоги пробной эксплуатации","시험 운행 결과 검토","試験運行の判断を確認","Revisar a decisão sobre o teste"],
    fleetPolicyWaiting: ["等待游戏确认上一次配车修改。","等待遊戲確認上一次配車變更。","Waiting for the game to confirm the last dispatch change.","Das Spiel muss die letzte Änderung der Buszuteilung noch bestätigen.","Игра ещё не подтвердила последнее изменение выпуска автобусов.","게임에서 이전 배차 변경을 확인하는 중입니다.","前回の配車変更がゲームに反映されるのを待っています。","Aguardando o jogo confirmar a última alteração na frota."],
    deferredAutomation: ["设置可修改，恢复自动运营后执行。","設定可修改，恢復自動化後執行。","Settings can be changed now and take effect when automation resumes.","Sie können die Einstellungen jetzt ändern. Sie gelten, sobald die Automatik wieder läuft.","Настройки можно изменить сейчас. Они вступят в силу после возобновления автоматизации.","지금 설정을 변경할 수 있습니다. 자동 운영을 재개하면 적용됩니다.","今変更した設定は、自動化を再開すると反映されます。","Você pode alterar as configurações agora. Elas entram em vigor quando a automação for retomada."],
    chooseNamedCandidates: ["取消勾选无道路名的候选（{n} 条）","取消勾選缺少道路名稱的候選（{n} 條）","Deselect candidates without road names ({n})","Vorschläge ohne Straßennamen abwählen ({n})","Снять выбор с линий без названий улиц ({n})","도로명이 없는 후보 선택 해제({n}개)","道路名のない候補の選択を解除（{n}件）","Desmarcar sugestões sem nomes de vias ({n})"],
    chooseNonDuplicate: ["取消勾选重复候选（{n} 条）","取消勾選重複的候選（{n} 條）","Deselect duplicate candidates ({n})","Doppelte Vorschläge abwählen ({n})","Снять выбор с повторяющихся линий ({n})","중복 후보 선택 해제({n}개)","重複候補の選択を解除（{n}件）","Desmarcar sugestões duplicadas ({n})"],
    recalculateCoverage: ["重新计算覆盖","重新計算涵蓋","Recalculate coverage","Abdeckung neu berechnen","Пересчитать охват","수요 충족률 다시 계산","カバー率を再計算","Recalcular cobertura"],
    selectionEstimateFailed: ["覆盖计算未完成，请重新计算。","涵蓋計算未完成，請重新計算。","Coverage calculation did not finish. Recalculate to continue.","Die Abdeckung konnte nicht berechnet werden. Starten Sie die Berechnung erneut.","Не удалось рассчитать охват. Запустите расчёт ещё раз.","수요 충족률을 계산하지 못했습니다. 다시 계산하세요.","カバー率を計算できませんでした。もう一度計算してください。","Não foi possível calcular a cobertura. Tente calcular novamente."],
    bulkFarePending: ["上一批票价仍在等待游戏确认。","上一批票價仍在等待遊戲確認。","The previous fare update is awaiting game confirmation.","Das Spiel muss die letzte Fahrpreisänderung noch bestätigen.","Игра ещё не подтвердила предыдущее изменение тарифов.","게임에서 이전 운임 변경을 확인하는 중입니다.","前回の運賃変更がゲームに反映されるのを待っています。","Aguardando o jogo confirmar a alteração anterior das tarifas."],
    bulkFareUnavailable: ["本城的公交票价策略还未可用。","本城的公車票價策略尚未可用。","The city's bus fare policy is unavailable.","Die Tarifrichtlinie für Busse ist in dieser Stadt noch nicht verfügbar.","Настройка тарифа на автобус в этом городе пока недоступна.","이 도시에서는 아직 버스 운임 정책을 사용할 수 없습니다.","この街ではバスの運賃設定をまだ利用できません。","A política de tarifas de ônibus ainda não está disponível nesta cidade."],
    bulkFareTrial: ["试运行线路暂不参与批量改价。","試營運路線暫不參與批次改價。","Trial routes are excluded from this fare update.","Linien im Testbetrieb sind von dieser Fahrpreisänderung ausgenommen.","Общее изменение тарифа не затронет линии в пробной эксплуатации.","시험 운행 중인 노선은 운임 일괄 변경에서 제외됩니다.","試験運行中の路線は運賃の一括変更の対象外です。","As linhas em teste ficam de fora desta alteração de tarifas."],
    fleetToggleLocked: ["线路正在更新，完成后可更改调车设置。","路線正在更新，完成後可變更調車設定。","Dispatch settings are available when the route update finishes.","Sobald die Linie aktualisiert ist, können Sie die Buszuteilung ändern.","Настройки выпуска автобусов можно будет изменить после обновления линии.","노선 업데이트가 끝나면 배차 설정을 변경할 수 있습니다.","路線の更新が終わると配車設定を変更できます。","Você poderá ajustar a frota quando a atualização da linha terminar."],
    trialReviewed: ["已评估 {n} 次","已評估 {n} 次","Evaluations · {n}","Auswertungen · {n}","Проведено оценок · {n}","평가 {n}회 완료","評価済み・{n}回","Avaliações realizadas · {n}"],
    shortTrialBaseline: ["原线路的观测记录不足，无法给出自动建议。请选择保留试运行线路或恢复原线路。","原路線的觀測紀錄不足，無法提供自動建議。請選擇保留試營運路線或恢復原路線。","There are too few observations of the original service for an automatic recommendation. Choose whether to keep the trial or restore the original routes.","Für eine automatische Empfehlung fehlen Daten zum bisherigen Betrieb. Entscheiden Sie, ob Sie die Testlinien beibehalten oder die bisherigen Linien wiederherstellen möchten.","Недостаточно данных о прежних линиях для автоматической рекомендации. Выберите, оставить ли пробные линии или восстановить прежние.","기존 노선의 관측 기록이 부족해 자동으로 추천할 수 없습니다. 시험 운행 노선을 유지할지 기존 노선을 복원할지 선택하세요.","元の路線の記録が少なく、自動で提案できません。試験運行中の路線を残すか、元の路線に戻すかを選んでください。","Faltam dados das linhas anteriores para uma recomendação automática. Escolha entre manter as linhas em teste e restaurar as anteriores."],
    rankAscending: ["从少到多 ↑","從少到多 ↑","Low to high ↑","Aufsteigend ↑","По возрастанию ↑","적은 순 ↑","少ない順 ↑","Crescente ↑"],
    rankDescending: ["从多到少 ↓","從多到少 ↓","High to low ↓","Absteigend ↓","По убыванию ↓","많은 순 ↓","多い順 ↓","Decrescente ↓"],
    smartDispatch: ["智能自动调车","智慧自動配車","Smart bus dispatch","Intelligente Buszuteilung","Умное распределение автобусов","스마트 자동 배차","スマート自動配車","Gestão automática da frota"],
    smartDispatchHelp: ["根据各线路的客流、候车情况和车场余量调整配车。","依各路線的運量、候車人數及車庫剩餘容量調整配車。","Adjusts the buses on each route using ridership, queues, and available depot capacity.","Passt die Buszahl je Linie an Fahrgastzahlen, Warteschlangen und freie Depotplätze an.","Число автобусов на каждой линии меняется с учётом пассажиропотока, очередей и доступного резерва вместимости автобусных парков.","노선별 이용객 수, 대기 승객 수, 차고지의 남은 배차 여력에 따라 배차 대수를 조정합니다.","各路線の利用者数、バスを待つ人数、車庫の空きに応じて配車台数を調整します。","Ajusta a quantidade de ônibus de cada linha conforme o fluxo de passageiros, as filas e a capacidade disponível nas garagens."],
    switchEnabled: ["已开启","已開啟","Enabled","Aktiviert","Включено","켜짐","有効","Ativado"],
    switchDisabled: ["已关闭","已關閉","Disabled","Deaktiviert","Отключено","꺼짐","無効","Desativado"],
    confirmedBusShare: ["已核实公交占比","已核實公車占比","Confirmed bus share","Bestätigter Busanteil","Подтверждённая доля людей в автобусах","확인된 버스 탑승자 비율","バス乗車中の割合（確認済み）","Proporção confirmada de pessoas em ônibus"],
    confirmedBusRiders: ["已核实车上人数","已核實車上人數","Confirmed bus riders","Erfasste Fahrgäste in Bussen","Подтверждённое число людей в автобусах","확인된 버스 탑승 인원","確認済みのバス乗車人数","Pessoas confirmadas nos ônibus"],
    liveTravelPartial: ["部分车辆的乘客名单未完整读到，显示已核实的人数和占比。","部分車輛的乘客名單未完整讀取，顯示已核實的人數和占比。","Some passenger lists could not be read in full. The count and share reflect confirmed riders.","Einige Fahrgastlisten konnten nur teilweise gelesen werden. Anzahl und Anteil berücksichtigen nur bestätigte Fahrgäste.","Не все списки пассажиров удалось прочитать полностью. Число и доля рассчитаны по подтверждённым данным.","일부 차량의 승객 목록을 모두 읽지 못했습니다. 확인된 승객만 인원과 비율에 반영했습니다.","一部の車両で乗客情報をすべて取得できませんでした。表示するバス乗車中の人数とその割合は、確認できた乗客数に基づきます。","Não foi possível ler todas as listas de passageiros por completo. A contagem de pessoas a bordo e a proporção exibida consideram os passageiros de ônibus confirmados."],
    appendLimit: ["计划追加条数","計畫追加條數","Routes to add","Anzahl zusätzlicher Linien","Сколько линий добавить","추가할 노선 수","追加する路線数","Linhas a adicionar"],
    appendMany: ["建议重新规划全部路网。仍可继续追加。","建議重新規劃全部路網。仍可繼續追加。","Consider rebuilding the city bus network. You can still add these routes.","Eine Neuplanung des gesamten Busnetzes wird empfohlen. Sie können die Linien dennoch hinzufügen.","Рекомендуется заново спланировать всю автобусную сеть. Вы по-прежнему можете добавить эти линии.","버스 노선망 전체를 다시 계획하는 것이 좋습니다. 그대로 노선을 추가해도 됩니다.","バス路線網全体の再計画をおすすめします。このまま路線を追加することもできます。","Considere refazer o plano de toda a rede de ônibus. Você ainda pode adicionar estas linhas."],
    appendCountChanged: ["按新的条数重新生成追加预览。","按新的條數重新產生追加預覽。","Create a new addition preview with this route count.","Erstellen Sie die Vorschau mit der neuen Linienzahl erneut.","Обновите предпросмотр с новым числом добавляемых линий.","변경된 노선 수로 추가 미리보기를 다시 생성하세요.","変更した路線数で追加候補のプレビューを作り直してください。","Gere outra prévia com a nova quantidade de linhas."],
    appendEmpty: ["未找到满足当前需求的追加线路。","未找到符合目前需求的追加路線。","No additional routes found for current demand.","Für die aktuelle Nachfrage wurden keine zusätzlichen Linien gefunden.","Для текущего спроса дополнительных линий не найдено.","현재 수요에 맞는 추가 노선을 찾지 못했습니다.","現在の需要に合う追加路線が見つかりませんでした。","Nenhuma linha adicional atende à demanda atual."],
    plannedNumber: ["建成后由游戏分配编号","建成後由遊戲分配編號","The game assigns a number when built","Das Spiel vergibt die Nummer beim Erstellen","Игра присвоит номер при создании","생성 시 게임에서 번호 자동 지정","作成時にゲームが番号を割り当てます","O jogo atribui o número ao criar a linha"],
    candidateNumber: ["候选 {n}","候選 {n}","Candidate {n}","Vorschlag {n}","Вариант {n}","후보 {n}","候補 {n}","Sugestão {n}"],
    findLineName: ["搜索线路名称或编号","搜尋路線名稱或編號","Search by route name or number","Linienname oder Nummer suchen","Поиск по названию или номеру линии","노선 이름 또는 번호 검색","路線名または番号で検索","Buscar por nome ou número da linha"],
    rebuildCity: ["重新规划并取代原有全部公交线路","重新規劃並取代原有全部公車路線","Replan and replace all existing bus routes","Alle Buslinien neu planen und ersetzen","Заново спланировать и заменить все автобусные линии","모든 버스 노선 재계획 및 교체","すべてのバス路線を再計画して置き換える","Replanejar e substituir todas as linhas de ônibus"],
    rebuildComparing: ["正在对比新旧线网的直达覆盖…","正在比較新舊線網的直達涵蓋…","Comparing direct coverage of the existing and proposed networks…","Die Abdeckung durch Direktverbindungen im bisherigen und im geplanten Netz wird verglichen…","Сравниваем охват поездок без пересадок в текущей и новой сетях…","기존 노선망과 새 노선망의 직통 수요 충족률 비교 중…","現在の路線網と新しい計画で直通移動のカバー率を比較中…","Comparando a cobertura de viagens diretas nas redes atual e proposta…"],
    roadNameUnavailable: ["这条候选线没有可用道路名","這條候選線沒有可用道路名","No road name available for this candidate","Für diesen Vorschlag fehlt ein nutzbarer Straßenname","Для этой линии нет подходящего названия улицы","이 후보 노선에 사용할 도로명이 없습니다","この候補に使用できる道路名がありません","Não há nome de via disponível para esta sugestão"],
    roadNamesNeedAction: ["请取消没有道路名的候选线，或在规划设置里选择游戏编号。","請取消沒有道路名的候選線，或在規劃設定裡選擇遊戲編號。","Deselect candidates without road names, or choose game numbering in planning settings.","Wählen Sie Vorschläge ohne Straßennamen ab oder wählen Sie in den Planungseinstellungen „Spielnummern“.","Снимите выбор с линий без названий улиц или выберите «Нумерация игры» в настройках планирования.","도로명이 없는 후보를 선택 해제하거나 계획 설정에서 ‘게임 번호’를 선택하세요.","道路名のない候補の選択を解除するか、計画設定で「ゲームの番号」を選んでください。","Desmarque as linhas sem nomes de vias ou escolha “Numeração do jogo” nas configurações de planejamento."],
    rebuildDraft: ["全市重建预览","全市重建預覽","Citywide rebuild preview","Vorschau des neuen Busnetzes","Предпросмотр замены всей сети","도시 전체 버스 노선망 교체 미리보기","市内全域の路線網再編プレビュー","Prévia da nova rede municipal"],
    rebuildReview: ["检查全市重建范围","檢查全市重建範圍","Review citywide replacement","Umfang der Ersetzung prüfen","Проверить, что будет заменено","전체 교체 범위 검토","全市の置き換え範囲を確認","Conferir o que será substituído na cidade"],
    rebuildScope: ["新建 {built} 条公交线路，替换 {routes} 条现有公交线路和 {stops} 个独立路边公交站点。","新建 {built} 條公車路線，替換 {routes} 條現有公車路線和 {stops} 個獨立路邊公車站。","New bus routes to build · {built}. Existing bus routes to replace · {routes}. Standalone roadside stops to replace · {stops}.","Neue Buslinien: {built}. Ersetzt werden bestehende Buslinien ({routes}) und eigenständige Haltestellen am Straßenrand ({stops}).","Будет создано автобусных линий: {built}. Под замену попадут существующие автобусные линии ({routes}) и отдельные остановки у дороги ({stops}).","버스 노선 {built}개를 새로 만들고 기존 버스 노선 {routes}개와 도로변 독립 정류장 {stops}개를 교체합니다.","バス路線を{built}本作成し、既存のバス路線{routes}本と道路沿いの独立したバス停{stops}か所を置き換えます。","Novas linhas de ônibus: {built}. Serão substituídos os seguintes itens: linhas de ônibus existentes ({routes}) e pontos de ônibus avulsos à beira da via ({stops})."],
    rebuildPolicy: ["全市重建也会删除手建和受保护的公交线路。公交总站、车场、其他交通方式和共用设施保留。","全市重建也會刪除手動建立和受保護的公車路線。公車總站、車庫、其他運輸系統和共用設施都會保留。","Citywide rebuilding will also delete manually created and protected bus routes. Terminals, depots, other transport modes and shared facilities are kept.","Bei der stadtweiten Ersetzung werden auch manuell erstellte und geschützte Buslinien gelöscht. Busbahnhöfe, Depots, andere Verkehrsmittel und gemeinsam genutzte Anlagen bleiben erhalten.","При замене будут удалены в том числе автобусные линии, созданные вручную, и защищённые автобусные линии. Автовокзалы, автобусные парки, другие виды транспорта и общие объекты сохранятся.","플레이어가 직접 만든 버스 노선과 보호된 버스 노선도 교체 시 삭제됩니다. 버스 터미널, 차고지, 다른 교통수단과 공용 시설은 유지됩니다.","手動で作成したバス路線と保護中のバス路線も削除・置き換えの対象です。バスターミナル、車庫、他の交通機関、共用施設は残ります。","A substituição inclui também a remoção das linhas de ônibus criadas manualmente e das linhas protegidas. Terminais, garagens, outros meios de transporte e instalações compartilhadas serão mantidos."],
    rebuildConfirm: ["确认重建","確認重建","Confirm rebuild","Ersetzung bestätigen","Подтвердить замену","교체 확정","置き換えを確定","Confirmar substituição"],
    rebuildCounts: ["新线 {built}/{requested} 条 · 已清理旧线 {routes}/{oldRoutes} 条 · 已清理旧站点 {stops}/{oldStops} 个","新線 {built}/{requested} 條 · 已清理舊線 {routes}/{oldRoutes} 條 · 已清理舊站點 {stops}/{oldStops} 個","New routes {built}/{requested} · Old routes removed {routes}/{oldRoutes} · Old stops removed {stops}/{oldStops}","Neue Linien {built}/{requested} · Alte Linien entfernt {routes}/{oldRoutes} · Alte Haltestellen entfernt {stops}/{oldStops}","Создано линий {built}/{requested} · Удалено старых линий {routes}/{oldRoutes} · Удалено старых остановок {stops}/{oldStops}","새 노선 생성 {built}/{requested} · 기존 노선 삭제 {routes}/{oldRoutes} · 기존 정류장 삭제 {stops}/{oldStops}","新設路線 {built}/{requested}・削除した旧路線 {routes}/{oldRoutes}・撤去した旧バス停 {stops}/{oldStops}","Linhas criadas {built}/{requested} · Linhas antigas removidas {routes}/{oldRoutes} · Pontos antigos removidos {stops}/{oldStops}"],
    rebuildComplete: ["全市公交重建完成","全市公車重建完成","Citywide bus rebuild complete","Das gesamte Busnetz wurde ersetzt","Автобусная сеть города заменена","도시 전체 버스 노선망 교체 완료","全市のバス路線網の再編が完了しました","Rede de ônibus da cidade substituída"],
    rebuildIncomplete: ["新线已建成，旧网有项目未能清理","新線已建成，舊網有項目未能清理","New routes built. Some old routes or stops could not be removed.","Neue Linien erstellt. Einige alte Linien oder Haltestellen konnten nicht entfernt werden.","Новые линии созданы. Часть старых линий или остановок удалить не удалось.","새 노선을 만들었지만 일부 기존 노선 또는 정류장을 삭제하지 못했습니다.","新路線を作成しました。一部の旧路線またはバス停を削除できませんでした。","As novas linhas foram criadas. Não foi possível remover todas as linhas ou pontos antigos."],
    rebuildScopeChanged: ["重建范围已变化，旧网保留。","重建範圍已變更，舊網保留。","Replacement scope changed. The previous network was kept.","Der Umfang der Ersetzung hat sich geändert. Das bisherige Netz bleibt erhalten.","Состав заменяемых объектов изменился. Прежняя сеть сохранена.","교체 범위가 변경되어 기존 노선망을 유지했습니다.","置き換えの範囲が変わったため、元の路線網を残しました。","O conjunto de itens a substituir mudou. A rede anterior foi mantida."],
    rebuildStopped: ["重建未完成，旧网保留。","重建未完成，舊網保留。","Rebuild stopped. The previous network was kept.","Ersetzung nicht abgeschlossen. Das bisherige Netz bleibt erhalten.","Замена не завершена. Прежняя сеть сохранена.","교체가 완료되지 않아 기존 노선망을 유지했습니다.","再編が完了しなかったため、元の路線網を残しました。","A substituição não foi concluída. A rede anterior foi mantida."],
    rebuildCancelled: ["已取消重建，旧网保留。","已取消重建，舊網保留。","Rebuild cancelled. The previous network was kept.","Ersetzung abgebrochen. Das bisherige Netz bleibt erhalten.","Замена отменена. Прежняя сеть сохранена.","교체가 취소되어 기존 노선망을 유지했습니다.","再編をキャンセルし、元の路線網を残しました。","Substituição cancelada. A rede anterior foi mantida."],
    rebuildPassengerCheckFailed: ["新线未在时限内通过乘客寻路检查，旧网保留。","新線未在時限內通過乘客尋路檢查，舊網保留。","The new routes did not pass passenger path checks in time. The previous network was kept.","Die Prüfung der Fahrgastwege für die neuen Linien wurde nicht rechtzeitig bestanden. Das bisherige Netz bleibt erhalten.","Новые линии не прошли проверку путей пассажиров за отведённое время. Прежняя сеть сохранена.","새 노선이 제한 시간 안에 승객 경로 검사를 통과하지 못해 기존 노선망을 유지했습니다.","新路線が制限時間内に乗客の経路確認を通過しなかったため、元の路線網を残しました。","As novas linhas não passaram na verificação dos trajetos dos passageiros dentro do prazo. A rede anterior foi mantida."],
    rebuildUnconfirmedStops: ["重建期间新增、未纳入确认清理范围的 {n} 个站点已保留。","重建期間新增、未納入確認清理範圍的 {n} 個站點已保留。","Kept {n} stops added during rebuild that were outside the confirmed cleanup scope.","Während des Netzumbaus hinzugefügte Haltestellen außerhalb des bestätigten Löschumfangs bleiben erhalten ({n}).","Сохранено остановок, добавленных во время замены и не вошедших в подтверждённый список объектов на удаление: {n}.","교체 중 새로 추가되어 확정된 삭제 범위에 포함되지 않은 정류장 {n}개를 유지했습니다.","再編中に追加され、確定した削除範囲に含まれていなかったバス停を{n}か所残しました。","Foram mantidos {n} pontos criados durante a substituição que estavam fora do escopo de limpeza confirmado."],
    rebuildAlreadyAbsent: ["另有 {n} 个已确认清理的站点在清理前已经不存在。","另有 {n} 個已確認清理的站點在清理前已不存在。","Another {n} stops in the confirmed cleanup scope were already absent before cleanup.","Weitere {n} Haltestellen aus dem bestätigten Löschumfang waren schon vor der Bereinigung nicht mehr vorhanden.","Ещё {n} остановок, включённых в подтверждённый список объектов на удаление, уже отсутствовали до начала очистки.","삭제 대상으로 확인한 정류장 중 {n}개는 정리 전에 이미 사라졌습니다.","確定した削除範囲に含まれるバス停のうち、さらに{n}か所は削除作業前にすでになくなっていました。","Outros {n} pontos no escopo de limpeza confirmado já não existiam antes da remoção."],
    liveShareFormula: ["当前在公交车上的人数 ÷ 当前在途人数。候车、步行、开车和乘坐其他交通工具的人也计入在途人数。","目前在公車上的人數 ÷ 目前在途人數。候車、步行、開車和搭乘其他交通工具的人也計入在途人數。","People aboard buses ÷ everyone travelling now, including passengers waiting, walking, driving or using other transport.","Personen in Bussen ÷ alle derzeit unterwegs befindlichen Personen. Dazu zählen auch Wartende, Fußgänger sowie Personen im Auto oder in anderen Verkehrsmitteln.","Люди в автобусах ÷ все, кто сейчас в пути. В общее число входят и те, кто ждёт транспорт, идёт пешком, едет на машине или другом транспорте.","현재 버스에 탄 사람 수 ÷ 현재 이동 중인 전체 인원. 대기 중이거나 걷는 사람, 운전자, 다른 교통수단 이용자도 전체 인원에 포함됩니다.","現在バスに乗っている人数 ÷ 現在移動中の人数。待っている人、徒歩や車で移動する人、他の交通機関の利用者も移動中の人数に含みます。","Pessoas nos ônibus agora ÷ total de pessoas em deslocamento. O total inclui quem espera transporte, caminha, dirige ou usa outros meios de transporte."],
    liveSample: ["采样 {time}","取樣 {time}","Sampled {time}","Erfasst · {time}","Замер · {time}","집계 시각 {time}","集計時刻 {time}","Medição · {time}"],
    allRiderLines: ["全线路榜单","全路線榜單","All bus routes","Alle Buslinien","Все автобусные линии","전체 버스 노선","全バス路線","Todas as linhas de ônibus"],
    lowUseLines: ["低客流线路","低客流路線","Low-ridership routes","Linien mit wenigen Fahrgästen","Линии с низким пассажиропотоком","이용객이 적은 노선","利用の少ない路線","Linhas com poucos passageiros"],
    gameHoursUnit: ["游戏小时","遊戲小時","game hours","Spielstunden","игр. ч","게임 내 시간","時間（ゲーム内）","h de jogo"],
    avgLoadBelow: ["平均载客率低于","平均載客率低於","Average occupancy below","Mittlere Auslastung unter","Средняя заполняемость ниже","평균 탑승률 미만 기준","平均乗車率の基準（未満）","Ocupação média abaixo de"],
    peakLoadBelow: ["峰值载客率低于（0 不限）","峰值載客率低於（0 不限）","Peak occupancy below (0 disables)","Spitzenauslastung unter (0 = aus)","Пиковая заполняемость ниже (0 — без ограничений)","최고 탑승률 미만 기준(0은 제한 없음)","最高乗車率の基準（未満、0で制限なし）","Ocupação máxima abaixo de (0 desativa o limite)"],
    alternativeLineName: ["{line} 按同一方向覆盖本站序，票价不高于本线。","{line} 以相同方向及順序停靠這些站，票價相同或更低。","{line} serves these stops in the same direction and order, at the same or lower fare.","{line} bedient diese Haltestellen in derselben Reihenfolge und Fahrtrichtung zum gleichen oder einem niedrigeren Fahrpreis.","Линия «{line}» обслуживает эти остановки в том же направлении и порядке по тому же или более низкому тарифу.","{line} 노선은 같은 방향과 순서로 이 정류장들을 운행하며 운임은 같거나 더 저렴합니다.","「{line}」は同じ順序でこれらのバス停に停まり、運賃も同額以下です。","A linha {line} atende aos mesmos pontos na mesma ordem e direção, com tarifa igual ou menor."],
    retireLineName: ["永久删除「{line}」？公交站会保留。此操作无法撤销。","永久刪除「{line}」？公車站會保留。這項操作無法復原。","Permanently remove “{line}”? Its bus stops will stay. This cannot be undone.","„{line}“ endgültig löschen? Die Haltestellen bleiben erhalten. Dies lässt sich nicht rückgängig machen.","Удалить линию «{line}» навсегда? Остановки останутся. Отменить удаление нельзя.","‘{line}’ 노선을 영구 삭제할까요? 정류장은 유지됩니다. 삭제 후에는 되돌릴 수 없습니다.","「{line}」を完全に削除しますか？ バス停は残ります。この操作は取り消せません。","Remover a linha “{line}” permanentemente? Os pontos de ônibus serão mantidos. Não é possível desfazer esta ação."],
    queueSampleRule: ["有候车或拥挤的采样占比上限","有候車或擁擠的取樣占比上限","Maximum share of samples with waiting or crowding","Maximaler Anteil der Messungen mit Wartenden oder Überfüllung","Максимальная доля замеров с очередями или переполнением","대기 또는 혼잡이 관측된 표본의 최대 비율","待ち客または混雑を記録したサンプルの割合の上限","Proporção máxima de amostras com espera ou lotação excessiva"],
    UseRoadNames: ["新线路命名","新路線命名","New line names","Namen neuer Linien","Названия новых линий","새 노선 이름","新路線の名前","Nomes das novas linhas"],
    nameByRoad: ["主要道路","主要道路","Main roads","Hauptstraßen","Основные улицы","주요 도로","主な道路","Vias principais"],
    nameByNumber: ["游戏编号","遊戲編號","Game numbering","Spielnummern","Нумерация игры","게임 번호","ゲームの番号","Numeração do jogo"],
    settingUseRoadNames: ["用于随后新建的线路。选主要道路时，缺少道路名的候选需要取消勾选，或改选游戏编号。","用於隨後新建的路線。選主要道路時，缺少道路名的候選需要取消勾選，或改選遊戲編號。","Applies to new routes. In main road mode, deselect candidates without road names or switch to game numbering.","Gilt für neue Linien. Bei „Hauptstraßen“ müssen Sie Vorschläge ohne Straßennamen abwählen oder zu „Spielnummern“ wechseln.","Только для новых линий. Если выбраны «Основные улицы», снимите выбор с линий без названий улиц или включите «Нумерация игры».","새로 만드는 노선에 적용됩니다. ‘주요 도로’를 사용할 때는 도로명이 없는 후보를 선택 해제하거나 ‘게임 번호’로 전환하세요.","今後作成する路線に適用します。「主な道路」を使う場合、道路名のない候補の選択を解除するか、「ゲームの番号」に切り替えてください。","Vale para novas linhas. Ao usar “Vias principais”, desmarque as sugestões sem nomes de vias ou mude para “Numeração do jogo”."],
    assetsOnlyPicked: ["仅看已选","僅看已選","Selected only","Nur ausgewählte","Только выбранные","선택한 항목만","選択済みのみ","Só selecionados"],
    assetsOnlySubscribed: ["仅看订阅资产","僅看訂閱資產","Subscribed only","Nur abonnierte","Только по подписке","구독 항목만","サブスクライブ済みのみ","Só itens assinados"],
    assetSubscribed: ["订阅资产","訂閱資產","Subscribed asset","Abonniertes Asset","Объект по подписке","구독한 에셋","サブスクライブ済みアセット","Item assinado"],
    assetFitsDepot: ["可由 {depots} 派出","可由 {depots} 派出","Compatible with {depots}","Einsetzbar ab {depots}","Выпуск возможен из следующих парков: {depots}","출고 가능한 차고지 · {depots}","出庫可能な車庫・{depots}","Garagens compatíveis · {depots}"],
    openAssetPicker: ["检查资产选择","檢查資產選擇","Review asset selection","Asset-Auswahl prüfen","Проверить выбранные объекты","에셋 선택 확인","選択したアセットを確認","Conferir recursos selecionados"],
    findFailedStop: ["定位失败站","定位失敗站","Locate failed stop","Fehlerhafte Haltestelle zeigen","Показать проблемную остановку","문제 정류장 찾기","設置できなかったバス停を表示","Localizar ponto com falha"],
    reviewFleet: ["查看车场运力","查看車庫運力","View depot capacity","Depotkapazität prüfen","Проверить доступную вместимость автобусных парков","차고지 배차 여력 보기","車庫の収容台数を確認","Ver capacidade das garagens"],
    lineDispatchGap: ["还差 {n} 辆到线","距離目標還差 {n} 輛","Short of target · {n}","Fehlende Busse · {n}","Не хватает автобусов · {n}","목표까지 {n}대 부족","目標まであと{n}台","Ônibus em falta · {n}"],
    lineWaitingDepot: ["等待车场运力","等待車庫運力","Waiting for depot capacity","Wartet auf verfügbare Fahrzeuge aus dem Depot","Ожидание свободных мест в парке","차고지의 배차 여력 대기 중","車庫の空き待ち","Aguardando vagas na garagem"],
    lineCountShort: ["实到 {v} / 目标 {n} 辆","實際營運 {v} 輛／目標 {n} 輛","In service {v} / Target {n}","Im Einsatz {v} / Soll {n}","На линии {v} / план {n}","운행 {v}대 / 목표 {n}대","運行中 {v}台 / 目標 {n}台","Em circulação {v} / meta {n}"],
    lineActualShort: ["实到 {v} 辆","實際營運 {v} 輛","Buses in service · {v}","Busse im Einsatz · {v}","Автобусов на линии · {v}","운행 중 {v}대","運行中 {v}台","Ônibus em circulação · {v}"],
    resumePlanCount: ["先应用修改后的推荐条数","先套用修改後的推薦條數","Apply the new line count first","Zuerst die neue Linienzahl übernehmen","Сначала примените новое число линий","변경한 추천 노선 수를 먼저 적용하세요","変更した提案路線数を先に適用してください","Aplique primeiro a nova quantidade de linhas"],
    quickGain: ["新增直达覆盖","新增直達涵蓋","Additional trips covered directly","Zusätzlich direkt abgedeckte Fahrten","Новые прямые поездки","새로 직통 연결되는 통행","新たな直通移動","Viagens adicionais com cobertura direta"],
    quickFleet: ["预计用车","預估用車","Estimated buses","Busbedarf","Нужно автобусов","예상 필요 차량","必要台数の予測","Ônibus previstos"],
    quickSlots: ["可分配车辆","可分配車輛","Buses available","Verfügbare Busse","Доступно автобусов","배차 가능 차량","配車可能台数","Ônibus disponíveis"],
    quickDuty: ["{day} 辆（日）/ {night} 辆（夜）","{day} 輛（日）／{night} 輛（夜）","{day} day / {night} night","Tags {day} / nachts {night}","Днём {day} / ночью {night}","주간 {day}대 / 야간 {night}대","昼 {day}台 / 夜 {night}台","Dia {day} / noite {night}"],
    reviewStateDone: ["已执行","已執行","Completed","Ausgeführt","Выполнено","실행 완료","実行済み","Executado"],
    reviewStateReview: ["待查看","待檢視","Review","Zu prüfen","На рассмотрении","검토 대기","確認待ち","Para revisar"],
    reviewStateBlocked: ["未执行","未執行","Blocked","Nicht ausgeführt","Не выполнено","실행 안 됨","未実行","Não executado"],
    reviewStateAttention: ["待处理","待處理","Needs attention","Handlungsbedarf","Требует внимания","조치 필요","要対応","Requer atenção"],
    reviewStateObserved: ["检查结果","檢查結果","Observed","Prüfergebnis","Результат проверки","점검 결과","確認結果","Resultado da verificação"],
    reviewSuggestions: ["查看建议","查看建議","Review suggestions","Vorschläge prüfen","Посмотреть предложения","추천 보기","提案を確認","Ver sugestões"],
    returnReport: ["返回运营报告","返回營運報告","Back to report","Zurück zum Bericht","Вернуться к отчёту","보고서로 돌아가기","レポートに戻る","Voltar ao relatório"],
    returnAutomation: ["返回自动运营","返回自動營運","Back to automation","Zurück zur Automatik","Вернуться к автоматике","자동 운영으로 돌아가기","自動化に戻る","Voltar à automação"],
    pkgCover: ["订阅封面", "訂閱封面", "Mod cover", "Mod-Titelbild", "Обложка мода", "모드 표지", "MOD 表紙", "Capa do mod"],
    ridershipView: ["客流趋势","客流趨勢","Ridership","Fahrgasttrend","Динамика","승객 추이","利用推移","Fluxo de passageiros"],
    recordsView: ["实时出行", "即時出行", "Live travel", "Unterwegs", "Поездки сейчас", "실시간 이동", "現在の移動", "Viagens agora"],
    rankingView: ["线路排行", "路線排行", "Line ranking", "Linienvergleich", "Рейтинг линий", "노선 순위", "路線ランキング", "Classificação"],
    clockAxis: ["游戏时间 · 时段结束", "遊戲時間 · 時段結束", "Game time · period end", "Spielzeit · Ende des Zeitraums", "Игровое время · конец периода", "게임 시간 · 구간 종료", "ゲーム内時刻・集計終了", "Hora do jogo · fim do período"],
    best45: ["单时段最高纪录 · 45 分钟","單時段最高紀錄 · 45 分鐘","Best 45 minutes","Höchstwert in 45 Minuten","Рекорд за 45 мин","45분 최고 기록","45分間の最高記録","Recorde em 45 min"],
    sourceSplit: ["乘车人次构成","搭乘人次組成","Boarding mix","Einstiege nach Fahrgastgruppe","Посадки по категориям","승차 건수 구성","乗車内訳","Perfil dos embarques"],
    localRiders: ["居民", "居民", "Residents", "Einwohner", "Жители", "주민", "住民", "Moradores"],
    guestRiders: ["游客", "遊客", "Tourists", "Touristen", "Туристы", "관광객", "観光客", "Turistas"],
    dayTotal: ["近 24 游戏小时", "近 24 遊戲小時", "Last 24 game hours", "Letzte 24 Spielstunden", "За 24 игровых часа", "최근 게임 내 24시간", "直近のゲーム内24時間", "Últimas 24 h de jogo"],
    dayDelta: ["较前 24 小时", "較前 24 小時", "vs previous 24 h", "ggü. den 24 h davor", "К прошлым 24 ч", "이전 24시간 대비", "前の24時間比", "vs. 24 h anteriores"],
    travelersNow: ["在途人数","在途人數","People travelling","Personen unterwegs","Людей в пути","이동 중인 인원","移動中の人数","Pessoas em viagem"],
    busNow: ["公交车上人数","公車上人數","People on buses","Menschen in Bussen","Людей в автобусах","버스 탑승 인원","バス車内の人数","Pessoas nos ônibus"],
    liveShare: ["公交车上人数占比", "公車上人數占比", "Share on buses", "Anteil in Bussen", "Доля в автобусах", "버스 탑승 비율", "バス乗車中の割合", "Proporção nos ônibus"],
    liveShareHelp: ["按同一游戏时刻统计，每人只算一次。正在候车或往车站走的人也计入在途人数。","以同一遊戲時刻統計，每人只算一次。候車或前往車站的人也計入在途人數。","Snapshot at one game time. Each person counts once. Waiting and walking to a stop count as travelling.","Momentaufnahme. Jede Person zählt einmal. Warten und der Weg zur Haltestelle zählen als unterwegs.","Снимок в один момент игрового времени. Каждый человек учитывается один раз. Те, кто ждёт автобус или идёт к остановке, также считаются находящимися в пути.","같은 게임 시각의 인원을 한 번씩 집계합니다. 정류장으로 걷거나 대기하는 사람도 이동 중에 포함합니다.","同じゲーム時刻に集計し、同じ人は1回だけ数えます。バス停へ歩いている人や待ち客も移動中の人数に含みます。","Retrato de um único momento do jogo. Cada pessoa conta uma vez. Quem espera ou caminha até o ponto está em viagem."],
    liveTravelLoading: ["正在读取在途人数。","正在讀取在途人數。","Reading current travel…","Aktuelle Fahrten werden erfasst …","Подсчёт людей в пути…","이동 중인 인원 확인 중…","移動中の人数を集計中…","Lendo a quantidade de pessoas em deslocamento…"],
    ShowTransferForecast: ["显示转乘预测", "顯示轉乘預測", "Show transfer forecast", "Umstiegsprognose anzeigen", "Показать прогноз пересадок", "환승 예측 표시", "乗り継ぎ予測を表示", "Mostrar previsão de baldeação"],
    settingShowTransferForecast: ["仅预估一次转乘，不计入覆盖率、配车或自动增建。","僅預估一次轉乘，不計入涵蓋率、配車或自動增建。","Forecasts one transfer. Direct trips govern coverage, fleets and automatic additions.","Prognose für einen Umstieg. Für Abdeckung, Fahrzeugzuteilung und automatische Ergänzungen zählen nur Direktfahrten.","Прогноз одной пересадки. Покрытие, выпуск и автоматическое добавление считают прямые поездки.","환승 1회를 예측할 뿐이며, 수요 충족률이나 배차, 자동 노선 추가에는 반영하지 않습니다.","乗り継ぎ1回を推計します。カバー率、配車、自動追加は直通で計算します。","Prevê uma baldeação. Cobertura, frota e adições automáticas usam viagens diretas."],
    transferForecastCount: ["转乘预测 · {n} 趟", "轉乘預測 · {n} 趟", "Transfer forecast · {n} trips", "Umstiegsprognose · {n} Fahrten", "Прогноз пересадок · {n} поездок", "환승 예측 · {n}건", "乗り継ぎ予測・{n} 件", "Previsão de baldeação · {n} viagens"],
    transferForecastHelp: ["这些出行没有直达方案，预计可经所选线路转乘一次。实际乘客行为请以游戏运行结果为准。","這些旅次沒有直達方案，預計可經選取路線轉乘一次。實際搭乘以遊戲運行結果為準。","Trips with no direct option that could use a selected line with one transfer. Actual trips depend on the simulation.","Geschätzte Fahrten ohne Direktverbindung, die mit einer gewählten Linie und einem Umstieg möglich wären. Die tatsächlichen Fahrten hängen von der Simulation ab.","Поездки без прямого маршрута, которые предположительно возможны с выбранной линией и одной пересадкой. Фактические поездки зависят от результатов симуляции.","직통 노선이 없으나 선택한 노선을 이용해 한 번 환승할 수 있을 것으로 추정되는 통행입니다. 실제 통행은 게임 시뮬레이션 결과에 따릅니다.","直通手段がなく、選択した路線を使って1回の乗り継ぎで行けると推計した移動です。実際の移動はゲームのシミュレーション結果によります。","Viagens sem opção direta que poderiam usar uma das linhas selecionadas com uma baldeação. As viagens reais dependem da simulação do jogo."],
    peopleUnit: ["人", "人", "people", "Personen", "чел.", "명", "人", "pessoas"],
    boardingScope: ["以下为游戏统计的公交上车人次。", "以下為遊戲統計的公車上車人次。", "Game statistics for bus boardings", "Spielstatistik zu Buseinstiegen", "Статистика посадок в автобусы", "게임의 버스 승차 횟수", "ゲーム統計のバス乗車回数", "Embarques registrados pelo jogo"],
    liveRank: ["当前人数最多的五条公交线，点击查看线路。","目前人數最多的五條公車路線，點選查看路線。","Top five by current count. Select a line to inspect it.","Die fünf Linien mit den meisten Fahrgästen an Bord. Linie für Details auswählen.","Пять лидеров по числу людей сейчас. Выберите линию.","현재 인원 기준 상위 5개입니다. 노선을 선택하세요.","現在の人数上位5路線。選択して詳細を表示。","Cinco linhas com mais pessoas agora. Selecione para ver."],
    rangeBoard: ["所选时段合计", "所選時段合計", "Total shown", "Summe im Zeitraum", "Итого за период", "선택 기간 합계", "表示期間の合計", "Total exibido"],
    moreEvents: ["更多记录", "更多紀錄", "More activity", "Weitere Einträge", "Все записи", "기록 더 보기", "さらに表示", "Mais registros"],
    reviewNeeds: ["低客流候选","低運量候選","Low-use candidates","Linien mit geringem Fahrgastaufkommen zur Prüfung","Кандидаты с низким пассажиропотоком","저이용 후보","低利用の候補","Linhas candidatas com poucos passageiros"],
    morePicks: ["全部候选线路", "所有候選路線", "All candidates", "Alle Vorschläge", "Все варианты", "후보 전체", "全候補", "Todas as propostas"],
    otherDispatch: ["其他配车策略生效中", "其他配車策略生效中", "Another fleet policy is active", "Andere Flottenregel aktiv", "Действует другая политика", "다른 배차 정책 적용 중", "他の配車設定が有効", "Outra política de frota ativa"],
    dispatchCounts: ["目标 {n} · 实到 {v} 辆", "目標 {n} · 實到 {v} 輛", "Target {n} · Actual {v}", "Ziel {n} · Ist {v}", "Цель {n} · На линии {v}", "목표 {n} · 실제 {v}대", "目標 {n} · 実車 {v} 台", "Meta {n} · Em serviço {v}"],
    dispatchRestore: ["恢复自动调车", "恢復自動配車", "Resume auto dispatch", "Automatik fortsetzen", "Возобновить автовыпуск", "자동 배차 재개", "自動配車に戻す", "Retomar frota automática"],
    dispatchPaused: ["自动调车已暂停", "自動配車已暫停", "Auto dispatch paused", "Zuteilung pausiert", "Автовыпуск приостановлен", "자동 배차 일시 중지", "自動配車一時停止", "Frota automática pausada"],
    dispatchAuto: ["自动调车", "自動配車", "Auto dispatch", "Automatische Zuteilung", "Автовыпуск", "자동 배차", "自動配車", "Frota automática"],
    dispatchFixed: ["手动配车", "手動配車", "Manual dispatch", "Manuelle Zuteilung", "Ручной выпуск", "수동 배차", "手動配車", "Frota manual"],
    sampleQueue: ["候车或拥挤占 {n}%", "候車或擁擠佔 {n}%", "Queues or crowding in {n}%", "Wartende oder Andrang bei {n}%", "Очереди или давка в {n}%", "대기 또는 혼잡 {n}%", "待客・混雑あり {n}%", "Fila ou lotação em {n}%"],
    noGain: ["未找到能增加覆盖的组合，请调整选择。","未找到可增加涵蓋的組合，請調整選擇。","No additional coverage. Change the selection.","Keine zusätzliche Abdeckung. Auswahl ändern.","Нет прироста охвата. Измените выбор.","추가로 충족할 수 있는 통행 수요가 없습니다. 선택을 변경하세요.","カバー範囲が増えません。選択を変更してください。","Sem cobertura adicional. Altere a seleção."],
    queueRule: ["有候车或拥挤的采样占比上限（%）","有候車或擁擠的取樣比例上限（%）","Max samples with queues or crowding (%)","Max. Anteil der Messungen mit Wartenden oder Andrang (%)","Макс. доля замеров с очередью или давкой (%)","대기 또는 혼잡 표본 비율 상한 (%)","待客・混雑ありの記録上限（%）","Proporção máxima de amostras com fila ou lotação excessiva (%)"],
    peakRule: ["峰值载客率低于（%，0 不限）","峰值載客率低於（%，0 不限）","Peak load below (%, 0 disables)","Spitzenauslastung unter (%, 0 deaktiviert)","Пиковая загрузка ниже (%, 0 без лимита)","최대 탑승률 미만 (%, 0 제한 없음)","最大乗車率未満（%、0 で無効）","Pico de ocupação abaixo de (%, 0 desativa)"],
    planUnserved: ["规划新增及未覆盖需求","規劃新增及未涵蓋需求","Plan for unmet demand","Versorgungslücken planen","Спланировать новые линии для неудовлетворённого спроса","미충족 수요 노선 계획","未対応の移動需要に向けて路線を計画","Planejar para demanda não atendida"],
    assetZoom: ["放大查看 {name}","放大檢視 {name}","Enlarge {name}","{name} vergrößern","Увеличить {name}","{name} 확대","{name} を拡大","Ampliar {name}"],
    assetSymbol: ["示意图","示意圖","Icon","Symbol","Значок","기호","アイコン","Símbolo"],
    assetMore: ["显示更多模型","顯示更多模型","Show more models","Weitere Modelle anzeigen","Ещё модели","모델 더 보기","さらにモデルを表示","Mostrar mais modelos"],
    nativeSample: ["45 分钟", "45 分鐘", "45 min", "45 Minuten", "45 мин", "45분", "45 分", "45 minutos"],
    walkingPlanOnly: ["步行距离用于规划和估算覆盖。乘客实际选路由游戏决定。","步行距離用於規劃與估算涵蓋範圍。乘客實際選路由遊戲決定。","Walking distances guide planning and coverage estimates. The game chooses each passenger’s path.","Gehstrecken dienen der Planung und der Schätzung der Abdeckung. Das Spiel berechnet die tatsächlichen Wege der Fahrgäste.","Расстояния пешком нужны для планирования и оценки охвата. Пути пассажиров выбирает игра.","도보 거리는 계획과 수요 충족률 추정에 쓰입니다. 실제 경로는 게임이 결정합니다.","徒歩距離は計画とカバー率の推定に使います。乗客の経路はゲームが決めます。","As distâncias a pé orientam o planejamento e a cobertura estimada. O jogo define o trajeto dos passageiros."],
    sampleClock: ["每 {n} 游戏分钟采样一次", "每 {n} 遊戲分鐘取樣一次", "Every {n} game minutes", "Alle {n} Spielminuten", "Каждые {n} игровых мин", "게임 시간 {n}분 간격", "ゲーム内 {n} 分ごと", "A cada {n} minutos de jogo"],
    lastSample: ["最近一次", "最近一次", "Latest", "Zuletzt", "Последний замер", "최근", "最新", "Mais recente"],
    samplePeak: ["时段峰值","時段峰值","Peak boardings","Maximum der Einstiege","Максимум посадок","최대 승차 건수","最大乗車数","Pico de embarques"],
    boardingUnit: ["人次", "人次", "boardings", "Einstiege", "посадок", "승차 건수", "乗車回数", "embarques"],
    sampleDelta: ["较上一时段", "較上一時段", "Change from previous period", "Änderung zum Vorzeitraum", "Изменение к прошлому периоду", "직전 구간 대비", "前の期間との差", "Variação desde o período anterior"],
    plotTime: ["距最近采样的游戏时间", "距最近取樣的遊戲時間", "Game time before latest sample", "Spielzeit vor der letzten Messung", "Игровое время до последнего замера", "마지막 표본 기준 게임 시간", "最新の記録からさかのぼったゲーム時間", "Tempo de jogo antes da última amostra"],
    loadTrend: ["候车与车上人数", "候車與車上人數", "Waiting and onboard riders", "Wartende und Fahrgäste im Bus", "На остановках и в автобусах", "대기 및 탑승 인원", "待ち人数と乗車人数", "Pessoas na espera e a bordo"],
    reviewUnchanged: ["修改任一指标后即可保存。", "修改任一指標後即可儲存。", "Change a value to save the criteria.", "Ändere einen Wert, um die Kriterien zu speichern.", "Измените значение, чтобы сохранить критерии.", "값을 변경하면 기준을 저장할 수 있습니다.", "値を変更すると基準を保存できます。", "Altere um valor para salvar os critérios."],
    autoLatestResult: ["最近一次实际执行", "最近一次實際執行", "Latest recorded operation", "Letzter aufgezeichneter Vorgang", "Последнее выполненное действие", "최근 기록된 작업", "直近に記録した操作", "Última operação registrada"],
    directBuildOutcome: ["已生成 {built} / {requested} 条线路", "已建立 {built} / {requested} 條路線", "Built {built} of {requested} lines", "{built} von {requested} Linien erstellt", "Создано {built} из {requested} маршрутов", "{requested}개 중 {built}개 노선 생성", "{requested} 路線中 {built} 路線を作成", "{built} de {requested} linhas criadas"],
    directBuildStop: ["方案 {route} · 第 {stop} 站", "方案 {route} · 第 {stop} 站", "Proposed line {route} · Stop {stop}", "Vorschlag {route} · Halt {stop}", "Маршрут {route} в плане · остановка {stop}", "후보 노선 {route} · {stop}번째 정류장", "候補路線 {route} · 停留所 {stop}", "Linha proposta {route} · Parada {stop}"],
    directBuildLine: ["方案 {route}", "方案 {route}", "Proposed line {route}", "Linienvorschlag {route}", "Маршрут {route} в плане", "후보 노선 {route}", "候補路線 {route}", "Linha proposta {route}"],
    directBuildMore: ["查看其余失败位置", "查看其餘失敗位置", "Show remaining failures", "Weitere Fehler anzeigen", "Показать остальные ошибки", "나머지 실패 위치 보기", "残りの失敗箇所を表示", "Ver demais falhas"],
    directBuildKept: ["旧线网已保留。成功的新线已追加。", "舊路網已保留。成功的新路線已追加。", "The original network was kept. Successful lines were added.", "Das bisherige Netz bleibt bestehen. Erfolgreiche Linien wurden hinzugefügt.", "Исходная сеть сохранена. Успешно созданные маршруты добавлены.", "기존 노선망을 유지하고 성공한 노선을 추가했습니다.", "元の路線網を維持し、作成できた路線を追加しました。", "A rede original foi mantida. As linhas criadas com sucesso foram adicionadas."],
    directBuildNothingReplaced: ["原有线路已保留。", "原有路線已保留。", "Existing lines were kept.", "Bestehende Linien wurden beibehalten.", "Существующие маршруты сохранены.", "기존 노선을 유지했습니다.", "既存路線を維持しました。", "As linhas existentes foram mantidas."],
    replacePartialNotice: ["部分线路建不成时，保留旧线，只追加建成的线路。", "部分路線無法建立時，保留舊路線，只追加成功的路線。", "If some lines fail, the original network stays and successful lines are added.", "Wenn einige Linien fehlschlagen, bleibt das bisherige Netz bestehen. Erfolgreiche Linien werden hinzugefügt.", "Если часть маршрутов не удастся создать, исходная сеть сохранится, а успешные маршруты будут добавлены.", "일부 노선 생성이 실패하면 기존 노선망을 유지하고 성공한 노선만 추가합니다.", "一部の路線を作成できない場合、元の路線網を維持し、作成できた路線だけを追加します。", "Se algumas linhas falharem, a rede original será mantida e as linhas bem-sucedidas serão adicionadas."],
    stopRoadUnavailable: ["原道路已不可用。", "原道路已無法使用。", "The original road is no longer available.", "Die ursprüngliche Straße ist nicht mehr verfügbar.", "Исходная дорога больше недоступна.", "기존 도로를 사용할 수 없습니다.", "元の道路を使用できません。", "A via original não está mais disponível."],
    stopModelUnavailable: ["已选站牌不可用。","已選站牌無法使用。","The selected stop styles are unavailable.","Die ausgewählten Haltestellenstile sind nicht verfügbar.","Выбранные модели остановок недоступны.","선택한 정류장 유형을 사용할 수 없습니다.","選んだ停留所のスタイルを使用できません。","Os modelos de ponto de ônibus selecionados estão indisponíveis."],
    stopPlacementMissing: ["已尝试放置，游戏未确认建站。", "已嘗試放置，遊戲未確認建站。", "The game did not confirm the attempted placement.", "Das Spiel hat die Platzierung nicht bestätigt.", "Игра не подтвердила размещение остановки.", "게임에서 정류장 설치를 확인하지 못했습니다.", "ゲームで停留所の設置を確認できませんでした。", "O jogo não confirmou a tentativa de instalação."],
    stopPlacementUnverified: ["检测到可能的站点，但未能确认它已正确连接道路。","偵測到可能的站點，但無法確認它已正確連接道路。","A possible stop was found, but its attachment could not be verified.","Eine mögliche Haltestelle wurde gefunden. Ihr Straßenanschluss ließ sich nicht verifizieren.","Обнаружена возможная остановка, но не удалось подтвердить её подключение к дороге.","정류장으로 보이는 개체가 있으나 도로 연결을 확인할 수 없습니다.","停留所の候補を検出しましたが、道路への接続を確認できませんでした。","Um possível ponto foi encontrado, mas sua ligação à via não pôde ser verificada."],
    stopLostAfterPlacement: ["提交线路前，站点已失效或脱离道路。","提交路線前，站點已失效或脫離道路。","The stop became unavailable before the line could be built.","Die Haltestelle war vor dem Erstellen der Linie nicht mehr verfügbar oder hatte ihren Straßenanschluss verloren.","До создания маршрута остановка стала недоступна или отсоединилась от дороги.","노선을 제출하기 전에 정류장을 사용할 수 없게 되었거나 도로에서 분리되었습니다.","路線を作成する前に停留所が使用できなくなりました。","O ponto ficou indisponível ou se desconectou da via antes da criação da linha."],
    routeCreationUnavailable: ["游戏未能创建这条线路。", "遊戲未能建立這條路線。", "The game could not create this line.", "Das Spiel konnte diese Linie nicht erstellen.", "Игра не смогла создать этот маршрут.", "게임에서 이 노선을 만들지 못했습니다.", "ゲームでこの路線を作成できませんでした。", "O jogo não conseguiu criar esta linha."],
    opsNotSynced: ["仍用原价","先前的票價","Previous fare","Bisheriger Fahrpreis","Прежний тариф","이전 운임","現在適用中の運賃","Tarifa anterior"],
    opsPaused: ["继续运行模拟后，才会更新配车和载客率。","繼續模擬後，才會更新配車和載客率。","Resume the simulation to update fleet and occupancy.","Simulation fortsetzen, um Fahrzeugzahlen und Auslastung zu aktualisieren.","Возобновите симуляцию, чтобы обновить число автобусов и заполняемость.","시뮬레이션을 재개하면 배차와 차량 탑승률이 갱신됩니다.","シミュレーションを再開すると、配車台数と乗車率が更新されます。","Retome a simulação para atualizar a frota e a ocupação."],
    fleetCapHeading: ["自动配车上限","自動配車上限","Automatic fleet limit","Obergrenze für automatische Zuteilung","Лимит автобусов при автоматическом распределении","자동 배차 상한","自動配車の上限","Limite da frota automática"],
    fleetCapField: ["最多自动配车","最多自動配車","Maximum automatic fleet","Höchstzahl automatisch zugeteilter Busse","Максимум автобусов при автоматическом распределении","자동 배차 최대 차량 수","自動配車の最大車両数","Máximo de ônibus na distribuição automática"],
    fleetCapUnlimited: ["按里程与实载调整", "依里程與實載調整", "Distance and live load", "Strecke und Auslastung", "По длине и загрузке", "거리와 실제 탑승 인원", "距離と乗車実績に連動", "Distância e ocupação"],
    fleetCapHint: ["填 0 自动调整。连续 3 次全线实载支持加车，才能超过按里程计算的初始上限。正数另设最高车数。","填 0 自動調整。連續 3 次全線實載支持加車，才能超過依里程計算的初始上限。正數另設最高車數。","Use 0 for automatic sizing. Exceeding the initial distance limit requires 3 consecutive high load readings across the line. A positive number adds a hard limit.","Bei 0 wird die Fahrzeugzahl automatisch angepasst. Erst 3 hohe Messungen der tatsächlichen Linienauslastung in Folge erlauben mehr Busse als die anfängliche, streckenabhängige Obergrenze. Ein positiver Wert legt eine zusätzliche feste Obergrenze fest.","При 0 размер парка меняется автоматически. Для превышения лимита по длине нужны 3 замера высокой загрузки всей линии подряд. Положительное число задаёт предел.","0은 자동입니다. 노선 전체의 실제 탑승량이 3회 연속 높아야 거리 기준 초기 한도를 넘습니다. 양수는 추가 상한입니다.","0 は自動です。路線全体の乗車実績が 3 回連続で十分な場合のみ距離に基づく初期限度を超えます。正の値は追加の上限です。","Use 0 para ajuste automático. Superar o limite inicial por distância exige 3 medições seguidas de alta ocupação na linha. Valores positivos definem um teto adicional."],
    fleetCapCount: ["最多 {n} 辆","最多 {n} 輛","Up to {n} buses","Bis zu {n} Busse","До {n} автобусов","최대 {n}대","最大 {n} 台","Até {n} ônibus"],
    fleetCapSave: ["保存配车上限","儲存配車上限","Save fleet limit","Obergrenze speichern","Сохранить лимит автобусов","배차 상한 저장","配車上限を保存","Salvar limite da frota"],
    fleetCapBad: ["请输入 0–10000 的整数。","請輸入 0–10000 的整數。","Enter a whole number from 0 to 10000.","Geben Sie eine ganze Zahl von 0 bis 10000 ein.","Введите целое число от 0 до 10000.","0부터 10000까지의 정수를 입력하세요.","0 から 10000 までの整数を入力してください。","Digite um número inteiro de 0 a 10000."],
    fleetCapInactive: ["选择“按客流增减”后，这个上限才会生效。固定配车仍使用你设的车辆数。","選擇“按客流增減”後，這個上限才會生效。固定配車仍使用你設的車輛數。","This limit takes effect in adaptive mode. Fixed fleets keep the target you set.","Die Obergrenze gilt bei bedarfsgerechter Zuteilung. Bei fester Fahrzeugzahl bleibt Ihr Zielwert bestehen.","Лимит действует при распределении по спросу. Фиксированное число автобусов остаётся заданным вами.","이 상한은 수요에 따른 배차에 적용됩니다. 고정 배차의 목표 대수는 그대로 유지됩니다.","上限は需要に応じた配車に適用されます。固定配車では指定した台数を維持します。","O limite vale no modo adaptativo. A frota fixa mantém a meta que você definiu."],
    fleetDayNight: ["白天 06:00–22:00，夜间 22:00–06:00。“按客流增减”会用当前时段的配车基础，再参考实时客流和昨天这个时间。","白天 06:00–22:00，夜間 22:00–06:00。依需求自動配車會參考現時段的計畫、即時客流與前一天同時段的記錄。","Day: 06:00–22:00. Night: 22:00–06:00. Adaptive dispatch starts from the current period's plan, then uses current ridership and the same time yesterday.","Tag: 06:00–22:00. Nacht: 22:00–06:00. Die bedarfsgerechte Zuteilung nutzt den Plan für diese Zeit, das aktuelle Fahrgastaufkommen und die Werte von gestern zur selben Uhrzeit.","День: 06:00–22:00. Ночь: 22:00–06:00. При распределении по спросу учитываются план на текущее время суток, текущий поток и данные за тот же час вчера.","주간 06:00–22:00 · 야간 22:00–06:00. 수요에 따른 배차는 현재 시간대 계획, 현재 승객 수, 전날 같은 시간대의 기록을 함께 반영합니다.","昼間 06:00–22:00 · 夜間 22:00–06:00。需要に応じた配車では、現在の時間帯の計画と、現在および前日の同時刻の利用状況を使います。","Dia: 06:00–22:00. Noite: 22:00–06:00. A distribuição adaptativa parte do plano do período e considera também o fluxo de passageiros atual e o do mesmo horário de ontem."],
    opsFleetLine: ["本线如何参与全市调车","這條路線如何參與全市配車","City allocation on this line","Stadtweite Zuteilung für diese Linie","Городское распределение для этой линии","이 노선의 시 전체 차량 배분","この路線の市内バス配分","Distribuição municipal nesta linha"],
    opsNoShare: ["单独调车","單獨調車","Dispatch separately","Busse separat zuteilen","Распределять автобусы отдельно","별도로 배차","個別に配車","Distribuir ônibus separadamente"],
    opsNoShareTip: ["按本线需求估算配车，不参与全市客流加权分配；仍受车场总运力限制。","依本線需求估算配車，不參與全市客流加權分配；仍受車庫總運力限制。","Estimate this line’s fleet independently of citywide passenger-weighted allocation. Total depot capacity still applies.","Die benötigte Fahrzeugzahl dieser Linie unabhängig von der stadtweiten, nach Fahrgastaufkommen gewichteten Verteilung schätzen. Die verfügbare Gesamtkapazität der Busdepots gilt weiterhin.","Число автобусов на линии рассчитывается по её спросу, без участия во взвешенном распределении по загрузке линий всего города. Общее ограничение по вместимости автобусных парков сохраняется.","이 노선의 수요에 따라 독립적으로 배차 대수를 추정하며, 도시 전체의 이용객 수에 따른 가중 배분에는 참여하지 않습니다. 단, 차고지의 전체 배차 여력 한도가 적용됩니다.","路線ごとの需要から配車台数を推計し、市全体の利用状況による重み付け配分には参加しません。ただし、車庫の車両供給上限は適用されます。","Estima a frota conforme a demanda desta linha, sem participar da distribuição ponderada pelo fluxo de passageiros da cidade. O limite total de capacidade das garagens continua valendo."],
    opsNotSharing: ["全市调车未开启，或本线未选择按客流增减。设置将在两者开启后生效。","開啟全市配車，並在這條路線選擇「依客流增減」後，才會套用這項設定。","Enable city balancing and adaptive service for this setting to take effect.","Aktivieren Sie die stadtweite und die bedarfsgerechte Zuteilung, damit diese Einstellung greift.","Включите городское распределение и режим по спросу, чтобы применить эту настройку.","이 설정을 적용하려면 시 전체 차량 배분과 수요에 따른 배차를 켜세요.","市内配分と需要に応じた配車を有効にすると、この設定が適用されます。","Ative a distribuição municipal e o modo adaptativo para aplicar esta opção."],
    opsReviewSteps: ["撤线前复核 {v}/12 次","撤線前複查 {v}/12 次","Withdrawal checks {v}/12","Prüfungen vor endgültiger Löschung der Linie: {v}/12","Проверки перед снятием линии: {v}/12","노선 폐지 검토 {v}/12","廃止前の確認 {v}/12","Verificações antes da remoção: {v}/12"],
    opsSkipHand: ["本线由玩家管理，单独改价或选择跟随全市。","這條路線由玩家管理。可自行設定票價或沿用全市票價。","Player line. Set a fare or use the city fare.","Spielerlinie. Sie können einen eigenen oder den stadtweiten Fahrpreis nutzen.","Линия игрока. Укажите свой тариф или примените городской.","플레이어가 관리하는 노선입니다. 개별 운임이나 도시 공통 운임을 설정할 수 있습니다.","プレイヤーが作成した路線です。個別運賃か市共通運賃を選べます。","Linha criada pelo jogador. Defina uma tarifa própria ou use a tarifa municipal."],
    opsChangeCount: ["改价后仍可在线路管理中单独修改。","改價後仍可在路線管理中單獨修改。","You can still change individual fares under Lines.","Einzelne Fahrpreise lassen sich weiterhin unter „Linien“ ändern.","Индивидуальные тарифы можно изменить в разделе «Линии».","노선 메뉴에서 개별 운임을 계속 변경할 수 있습니다.","路線画面で個別運賃を引き続き変更できます。","Você ainda pode alterar as tarifas individuais em Linhas."],
    hubSeparate: ["枢纽专线独立规划，只追加你选中的专线。","轉運站專線獨立規劃，只追加你選中的專線。","Plan shuttles separately. Only selected shuttles are added.","Planen Sie Zubringer zu Verkehrsknoten getrennt. Nur ausgewählte Linien werden angelegt.","Планируйте маршруты к пересадочным узлам отдельно. Будут добавлены только выбранные линии.","교통 거점 연결 노선을 따로 계획합니다. 선택한 노선만 추가됩니다.","交通拠点への連絡路線を別に計画できます。選んだ路線だけを追加します。","Planeje separadamente as linhas de ligação a terminais. Só as linhas selecionadas serão criadas."],
    hubPreviewAction: ["预览枢纽专线","預覽接駁專線","Preview shuttles","Zubringer zu Verkehrsknoten ansehen","Предпросмотр маршрутов к узлам","거점 연결 노선 미리보기","連絡路線をプレビュー","Visualizar linhas de ligação"],
    hubBuildAction: ["生成所选 {n} 条枢纽专线","建立選取的 {n} 條接駁專線","Build {n} selected shuttles","{n} ausgewählte Zubringer zu Verkehrsknoten anlegen","Создать выбранные линии к узлам: {n}","선택한 거점 연결 노선 {n}개 생성","選んだ連絡路線 {n} 本を作成","Criar {n} linhas de ligação selecionadas"],
    hubPreviewHeading: ["枢纽专线预览","接駁專線預覽","Shuttle preview","Vorschau der Zubringer zu Verkehrsknoten","Маршруты к узлам · Предпросмотр","거점 연결 노선 미리보기","連絡路線のプレビュー","Prévia das linhas de ligação"],
    hubEditTerminals: ["更改枢纽","更換轉運站","Change hubs","Verkehrsknoten wechseln","Сменить пересадочные узлы","교통 거점 변경","交通拠点を変更","Trocar terminais"],
    hubRegular: ["规划普通线路","規劃普通路線","Plan regular routes","Reguläre Linien planen","Планировать обычные маршруты","일반 노선 계획","一般路線を計画","Planejar linhas regulares"],
    hubDraftNotice: ["当前预览会被替换。已生成的线路会保留。","這會取代目前的預覽。已建立的路線會保留。","The current preview will be replaced. Built routes are retained.","Die aktuelle Vorschau wird ersetzt. Bereits angelegte Linien bleiben bestehen.","Текущий предпросмотр будет заменён. Созданные линии сохранятся.","현재 미리보기는 바뀌며, 이미 만든 노선은 유지됩니다.","現在のプレビューを入れ替えます。作成済みの路線は残ります。","A prévia atual será substituída. As linhas já criadas serão mantidas."],
    hubWait: ["正在计算另一份方案。你仍可以选择枢纽，完成后再预览。","正在計算另一份方案。你仍可以選擇轉運站，完成後再預覽。","A plan is running. You can choose hubs now and preview when it finishes.","Eine Planung läuft bereits. Wählen Sie jetzt die Knoten und öffnen Sie danach die Vorschau.","Расчёт уже запущен. Выберите узлы сейчас и откройте предпросмотр после его завершения.","노선 계획을 계산 중입니다. 지금 거점을 선택하고 계산이 끝나면 미리 볼 수 있습니다.","計画を計算中です。先に交通拠点を選び、計算後にプレビューできます。","Já há um cálculo em andamento. Escolha os terminais agora e abra a prévia quando ele terminar."],
    hubSwapWait: ["请先决定保留还是恢复正在试运行的线路。","請先決定要保留試營運路線，還是恢復原有路線。","Decide whether to keep the trial lines or restore the original lines first.","Zuerst die Testlinien übernehmen oder das vorige Netz wiederherstellen.","Сначала решите, оставить линии в пробной эксплуатации или восстановить прежние линии.","먼저 시험 운행 노선을 유지할지, 기존 노선을 복원할지 결정하세요.","先に試験路線を採用するか、元の路線を復元してください。","Mantenha as linhas em teste ou restaure as anteriores primeiro."],
    hubSelectFirst: ["先选择至少一个枢纽。","先選擇至少一個轉運站。","Choose at least one hub.","Mindestens einen Verkehrsknoten auswählen.","Выберите хотя бы один пересадочный узел.","교통 거점을 하나 이상 선택하세요.","交通拠点を 1 つ以上選んでください。","Escolha pelo menos um terminal."],
    hubNoRoutes: ["没有可生成的枢纽专线。请查看下方原因。","目前無法建立接駁專線。請查看下方原因。","No shuttle can be built. See the reasons below.","Es lässt sich kein Zubringer anlegen. Die Gründe stehen unten.","Не удалось создать ни одной линии к узлу. Причины указаны ниже.","만들 수 있는 거점 연결 노선이 없습니다. 아래에서 이유를 확인하세요.","作成できる連絡路線はありません。理由は下に表示されます。","Não foi possível criar linhas de ligação. Consulte os motivos abaixo."],
    boardingHeading: ["全市公交乘车人次","全市公車搭乘人次","Citywide bus boardings","Buseinstiege in der ganzen Stadt","Посадки в автобусы по всему городу","시 전체 버스 승차 건수","市内全体のバス乗車回数","Embarques em ônibus na cidade"],
    boardingDay: ["每日","每日","Daily","Täglich","По дням","일별","日別","Diário"],
    boardingWeek: ["每周","每週","Weekly","Wöchentlich","По неделям","주별","週別","Semanal"],
    boardingMonth: ["每月","每月","Monthly","Monatlich","По месяцам","월별","月別","Mensal"],
    boardingLatest: ["最近一段 · {n} 人次","最近一期 · {n} 人次","Latest period · {n} boardings","Letzter Zeitraum · {n} Einstiege","Последний период · {n} посадок","최근 기간 · {n}회 승차","直近の期間 · {n} 回乗車","Último período · {n} embarques"],
    boardingSingleDay: ["每点合计 1 个游戏日 · 从旧到新","每個資料點合計 1 個遊戲日 · 由舊到新","Each point totals 1 in-game day · Oldest to newest","Jeder Punkt umfasst 1 Spieltag · Älteste Werte zuerst","Точка за 1 игровой день · От ранних данных к поздним","점 하나는 게임 내 1일 합계 · 오래된 기록부터","各点はゲーム内 1 日の合計 · 古い順","Cada ponto soma 1 dia de jogo · Do mais antigo ao mais recente"],
    boardingPeriod: ["每点合计 {n} 个游戏日 · 从旧到新","每個資料點合計 {n} 個遊戲日 · 由舊到新","Each point totals {n} in-game days · Oldest to newest","Jeder Punkt umfasst {n} Spieltage · Älteste Werte zuerst","Точка за {n} игровых дн. · От ранних данных к поздним","점 하나는 게임 내 {n}일 합계 · 오래된 기록부터","各点はゲーム内 {n} 日の合計 · 古い順","Cada ponto soma {n} dias de jogo · Do mais antigo ao mais recente"],
    boardingDescription: ["使用游戏的全市公交统计。换乘公交会再计一次。","採用遊戲的全市公車統計。轉乘另一班公車時會再計一次。","Uses citywide game statistics. Boarding another bus counts again.","Grundlage ist die Stadtstatistik des Spiels. Beim Umstieg in einen weiteren Bus zählt der Einstieg erneut.","По городской статистике игры. Пересадка в другой автобус считается новой посадкой.","게임의 시 전체 통계를 사용합니다. 다른 버스로 갈아타면 승차가 한 번 더 집계됩니다.","ゲーム内の市全体の統計です。別のバスに乗り継ぐと、乗車回数がもう 1 回加算されます。","Usa as estatísticas da cidade no jogo. Embarcar em outro ônibus conta novamente."],
    boardingNoData: ["没有完整的统计时段。继续运行城市后再看。","還沒有完整的統計時段。繼續模擬以收集資料。","No complete periods yet. Let the city run to collect data.","Noch kein vollständiger Zeitraum. Lassen Sie die Stadt weiterlaufen, um Daten zu sammeln.","Полных периодов ещё нет. Дайте городу поработать, чтобы накопить данные.","아직 집계가 끝난 기간이 없습니다. 도시를 더 실행해 데이터를 모으세요.","集計の終わった期間がありません。シミュレーションを進めてデータを集めてください。","Ainda não há períodos completos. Deixe a cidade rodar para coletar dados."],
    boardingPoint: ["这一段 · {n} 人次","這一段 · {n} 人次","This period · {n} boardings","Dieser Zeitraum · {n} Einstiege","Этот период · {n} посадок","선택한 기간 · {n}회 승차","選択した期間 · {n} 回乗車","Neste período · {n} embarques"],
    toolPlanning: ["规划工具","規劃工具","Planning tools","Planungsinstrumente","Инструменты планирования","계획 도구","プランニングツール","Ferramentas de planejamento"],
    toolCity: ["城市维护","城市維護","City maintenance","Wartung der Stadt","Городское техобслуживание","도시 정비","街のメンテナンス","Manutenção da cidade."],
    autoChanges: ["线路改动与诊断","路線改動與診斷","Route changes and diagnostics","Routenänderungen und Diagnosen","Изменения маршрута и диагностика","노선 변경 및 진단","経路変更と診断","Mudanças de rota e diagnósticos."],
    autoHistory: ["检查时间与最近操作","檢查時間與最近操作","Checks and recent activity","Überprüfungen und aktuelle Aktivitäten","Проверки и недавняя деятельность","점검 시각 및 최근 작업","チェックや最近の活動","Verificações e atividade recente."],
    routeSelectHint: ["点线路看地图 · 勾选决定是否生成","點選路線查看 · 勾選要建立的路線","Select a line to view it · Check it to build","Linie zum Anzeigen anklicken · Zum Anlegen auswählen","Нажмите на линию для просмотра · Отметьте её для создания","노선을 클릭하여 지도에서 확인 · 체크하여 생성 여부 선택","路線をクリックして地図で確認 · チェックを入れて作成","Clique na linha para ver · Marque para criar"],
    serviceFleetTitle: ["配车","車輛數量","Vehicle count","Anzahl der Busse","Число автобусов","버스 대수","バスの台数","Quantidade de ônibus"],
    serviceFareTitle: ["票价","票價","Fare","Fahrpreis","Тариф","운임","運賃","Preço da tarifa"],
    mapDragHint: ["拖动平移 · 滚轮缩放","拖動平移 · 滾輪縮放","Drag to pan · Scroll to zoom","Ziehen zum Verschieben · Scrollen zum Zoomen","Перетащите карту для перемещения · Прокрутите для масштаба","드래그하여 이동 · 스크롤하여 확대 또는 축소","ドラッグで移動 · スクロールで拡大・縮小","Arraste para mover · Role para ampliar ou reduzir"],
    mapFocusHint: ["仅显示所选线路和站点","僅顯示所選路線和站點","Showing the selected route and its stops","Ausgewählte Linie und ihre Haltestellen","Показаны выбранная линия и её остановки","선택한 노선과 정류장을 표시 중입니다","選択した路線とそのバス停のみを表示","Mostrando a linha selecionada e suas paradas"],
    opsMain: ["自动化开关","自動化開關","Automation","Automatik einstellen","Настройки автоматизации","자동 운영 설정","自動化の設定","Configurações de automação"],
    opsFares: ["全市票价","全市票價","City fares","Stadttarife","Городские тарифы","도시 전체 운임","市内の運賃","Tarifa municipal"],
    opsFleet: ["车辆分配","車輛分配","Fleet allocation","Fahrzeugzuteilung","Распределение автобусов","차량 배분","車両の配分","Distribuição de ônibus"],
    opsReview: ["线路增减","路線增減","Add or remove lines","Linien hinzufügen oder entfernen","Добавление и снятие линий","노선 증감","路線の増減","Adicionar e remover linhas"],
    opsCityPrice: ["新建线路票价","新建路線票價","New line fare","Fahrpreis für neue Linien","Тариф для новых линий","신규 노선 운임","新規路線の運賃","Tarifa para novas linhas"],
    opsCityTip: ["输入 0 为免费。已保护和试运行中的线路不参与批量改价。","輸入 0 可將票價設為免費。受保護及試營運中的路線不會一起改價。","Enter 0 for free rides. Bulk fare changes exclude protected routes and routes on trial.","Geben Sie für kostenlose Fahrten 0 ein. Geschützte Linien und Linien im Testbetrieb sind von der Sammeländerung ausgenommen.","Введите 0 для бесплатного проезда. Общее изменение тарифа не затронет защищённые линии и линии в пробной эксплуатации.","무료 승차로 설정하려면 0을 입력하세요. 보호 중이거나 시험 운행 중인 노선은 일괄 운임 변경에서 제외됩니다.","無料にするには0を入力してください。保護中または試験運行中の路線は一括変更の対象外です。","Digite 0 para viagens gratuitas. A alteração em lote não afeta linhas protegidas ou em teste."],
    opsFuture: ["仅用于新建线路","僅用於新建路線","New lines only","Nur für neue Linien","Только для новых линий","새 노선에만 적용","新規路線のみに適用","Só para novas linhas"],
    opsExisting: ["同步已有线路","同步已有路線","Apply to existing lines","Auf bestehende Linien anwenden","Применить к существующим линиям","기존 노선에 적용","既存路線に適用","Aplicar às linhas existentes"],
    opsHand: ["包括玩家手绘线路","包括玩家手動建立路線","Include player-drawn lines","Selbst angelegte Linien einbeziehen","Включить линии игрока","플레이어가 만든 노선 포함","プレイヤー作成の路線を含める","Incluir linhas criadas pelo jogador"],
    opsOverride: ["覆盖单独定价","覆寫個別票價","Replace individual fares","Individuelle Fahrpreise überschreiben","Заменить индивидуальные тарифы","개별 운임 덮어쓰기","個別運賃を上書き","Substituir tarifas individuais"],
    opsKeep: ["保留单独定价","保留單獨定價","Keep individual fares","Individuelle Fahrpreise beibehalten","Сохранить индивидуальные тарифы","개별 운임 유지","個別運賃を維持","Manter tarifas individuais"],
    opsMod: ["模组线路和已选择跟随的线路","模組路線和已選擇跟隨的路線","Managed and opted-in lines","Verwaltete Linien und Linien mit gewähltem Stadttarif","Управляемые и подключённые линии","관리 중이거나 적용을 허용한 노선","管理中および適用を許可した路線","Linhas gerenciadas pelo mod e linhas que seguem a tarifa municipal"],
    opsAllFree: ["设为免费","設為免費","Set free","Fahrten kostenlos machen","Сделать проезд бесплатным","무료로 설정","無料にする","Tornar as viagens gratuitas"],
    opsTarget: ["将调整 {n} 条已有线路，另有 {skip} 条保持原价。","將調整 {n} 條已有路線，另有 {skip} 條保持原價。","Apply to {n} existing lines. Leave {skip} unchanged.","Auf {n} bestehende Linien anwenden. {skip} bleiben unverändert.","Применить к существующим линиям: {n}. Без изменений: {skip}.","기존 노선 {n}개에 적용합니다. {skip}개는 변경하지 않습니다.","既存の {n} 路線に適用します。{skip} 路線は変更しません。","Aplicar a {n} linhas existentes. Manter {skip} sem alterações."],
    opsPriceApply: ["确认将 {n} 条线路改为 {p}，之后新建线路也用此票价。","確認將 {n} 條路線改為 {p}，之後新建路線也用此票價。","Set {n} lines and new lines to {p}?","Fahrpreis für {n} Linien und neue Linien auf {p} setzen?","Установить тариф {p} для выбранных линий ({n}) и для новых линий?","노선 {n}개와 앞으로 만들 노선의 운임을 {p}(으)로 설정할까요?","選択した {n} 路線と今後作成する路線の運賃を {p} にしますか？","Definir a tarifa de {n} linhas e das novas linhas como {p}?"],
    opsApply: ["应用票价设置","應用票價設定","Apply fare settings","Fahrpreiseinstellungen übernehmen","Применить настройки тарифа","운임 설정 적용","運賃設定を適用","Aplicar configurações de tarifa"],
    opsDo: ["确认改价","確認改價","Confirm fares","Fahrpreisänderung bestätigen","Подтвердить изменение тарифа","운임 변경 확정","運賃変更を確定","Confirmar alteração de tarifa"],
    opsConfirm: ["已确认 {ok} 条 · 等待游戏确认 {wait} 条 · 未确认 {fail} 条","已確認 {ok} 條 · 等待遊戲確認 {wait} 條 · 未確認 {fail} 條","Confirmed {ok} · Pending {wait} · Unconfirmed {fail}","Bestätigt {ok} · Ausstehend {wait} · Unbestätigt {fail}","Подтверждены {ok} · Ожидают подтверждения игры {wait} · Не подтверждены {fail}","확인 {ok} · 대기 {wait} · 미확인 {fail}","確認済み {ok} · 待機中 {wait} · 未確認 {fail}","Confirmado {ok} · Pendente {wait} · Não confirmado {fail}"],
    opsLocal: ["单独定价","單獨定價","Individual fare","Eigener Fahrpreis","Индивидуальный тариф","개별 운임","個別運賃","Tarifa individual"],
    opsLinked: ["跟随全市","跟隨全市","City fare","Stadtweiter Fahrpreis","Городской тариф","시 공통 운임","市共通運賃","Tarifa municipal"],
    opsBack: ["改用全市票价 {p}","改用全市票價 {p}","Use city fare {p}","Stadtweiten Fahrpreis {p} übernehmen","Перейти на городской тариф {p}","시 공통 운임 {p} 적용","市共通運賃 {p} に戻す","Usar a tarifa municipal de {p}"],
    opsLocalTip: ["单独设置的票价优先于全市票价。批量调价会默认保留它。","個別設定的票價優先於全市票價。全市批次調價時預設保留。","An individual fare takes priority over the city fare. Citywide fare changes keep it by default.","Der Linienfahrpreis hat Vorrang vor dem Stadttarif. Bei stadtweiten Änderungen bleibt er standardmäßig bestehen.","Индивидуальный тариф важнее общегородского. При изменении тарифа по городу он по умолчанию сохраняется.","이 노선에 따로 정한 운임이 시 공통 운임보다 우선합니다. 시 전체 운임을 변경할 때도 기본적으로 유지됩니다.","個別運賃は市の共通運賃より優先されます。市全体で運賃を変えるときも、初期設定では維持されます。","A tarifa da linha tem prioridade sobre a tarifa da cidade. Alterações gerais preservam essa tarifa por padrão."],
    opsCapacity: ["车场总容量","車場總容量","Total depot capacity","Gesamtkapazität der Busdepots","Общая вместимость автобусных депо","버스 차고지 전체 수용량","バス車庫の総容量","Capacidade total das garagens de ônibus"],
    opsReserve: ["手动及其他线路预留","手動及其他路線預留","Manual and other lines","Für manuelle und andere Linien reserviert","Резерв для линий с ручным выпуском и других линий","수동 배차 및 기타 노선에 배정","手動配車・その他の路線の確保台数","Reserva para linhas manuais e demais linhas"],
    opsNeed: ["计划需要","計劃需要","Needed","Benötigt","Потребность","필요 대수","必要台数","Necessários"],
    opsGive: ["分配目标","分配目標","Target allocation","Geplante Zuteilung","План распределения","목표 배차 대수","配車目標","Meta de distribuição"],
    opsNeedMore: ["还缺 {n} 辆。优先保证各线基本班次，实际派车由游戏决定。","還缺 {n} 輛。優先保證各線基本班次，實際派車由遊戲決定。","Short by {n} buses. Minimum service takes priority. The game dispatches vehicles.","Es fehlen {n} Busse. Die Mindestversorgung hat Vorrang. Das Spiel teilt Fahrzeuge zu.","Не хватает автобусов: {n}. Приоритет у минимального обслуживания. Автобусы выпускает игра.","버스 {n}대가 부족합니다. 최소 운행을 우선하며 실제 배차는 게임이 처리합니다.","バスが {n} 台不足しています。最低限の運行を優先し、実際の配車はゲームが行います。","Faltam {n} ônibus. O atendimento mínimo vem primeiro. O jogo faz o despacho."],
    opsSupplyOk: ["容量足够。这里显示计划配车，实际到位数量见线路管理。","車庫容量足以支援配車目標。請到「路線管理」查看實際分配的車輛。","Capacity covers targets. Check assigned buses under Lines.","Genug Kapazität für die Zielwerte. Unter „Linien“ stehen die zugeteilten Busse.","Вместимости хватает для целевого числа автобусов. Фактическое число автобусов на линии см. в разделе «Линии».","차량 배분 목표를 충족할 수 있습니다. 실제 배정 차량은 노선 메뉴에서 확인하세요.","目標台数を満たせます。配車済みのバスは路線画面で確認してください。","Há capacidade para as metas. Confira os ônibus alocados em Linhas."],
    opsWaitData: ["等待正常运营数据，请让游戏继续运行。","等待正常營運資料，請讓遊戲繼續執行。","Waiting for service data. Resume the simulation.","Warten auf Betriebsdaten. Lassen Sie die Simulation weiterlaufen.","Ожидание данных о работе линий. Не останавливайте симуляцию.","정상 운행 데이터를 기다리고 있습니다. 시뮬레이션을 계속 실행하세요.","運行データを収集中です。シミュレーションを進めてください。","Aguardando dados de operação. Deixe a simulação em andamento."],
    opsShare: ["按全市客流分配车辆","按全市客流分配車輛","Balance vehicles across the city","Busse stadtweit nach Fahrgastaufkommen verteilen","Распределять автобусы по городу с учётом спроса","시 전체 이용객 수에 따라 배차","市全体の利用状況に応じて配車","Distribuir ônibus conforme o fluxo de passageiros na cidade"],
    opsShareTip: ["先预留固定配车，再给持续排队且拥挤的线路分车。只调整采用客流调车的线路。","先預留固定配車，再給持續排隊且擁擠的路線分車。只調整採用客流調車的路線。","Reserve fixed fleets first. Prioritize queues and crowded buses on adaptive lines only.","Zuerst Busse für feste Fahrzeugzahlen reservieren. Bei bedarfsgerecht betriebenen Linien werden dann diejenigen mit anhaltenden Warteschlangen und überfüllten Bussen bevorzugt.","Сначала резервируются автобусы для линий с фиксированным числом машин. Оставшиеся автобусы распределяются с учётом заполненности автобусов и очередей, в первую очередь на линии с устойчивыми очередями и высокой загрузкой. Корректируются только линии с распределением по спросу.","고정 배차 차량을 먼저 확보한 뒤, 대기와 혼잡이 지속되는 노선을 우선 배차합니다. 수요에 따른 배차 노선만 조정합니다.","固定配車の台数を先に確保します。残りは乗車中の人数、待ち客、混雑状況などに応じて配分します。需要に応じて配車する路線だけを調整します。","Reserve primeiro as frotas fixas. Dê prioridade a filas e lotação apenas nas linhas adaptativas."],
    opsCost: ["节约车辆","節約車輛","Use fewer buses","Busse einsparen","Экономия автобусов","차량 절약","車両数を抑える","Poupar ônibus"],
    opsEven: ["均衡","均衡","Balanced","Ausgewogen","Баланс","균형 배분","バランス重視","Equilíbrio"],
    opsRiders: ["减少等待","減少等待","Shorter waits","Wartezeit verkürzen","Сокращение ожидания","대기 시간 단축","待ち時間を短縮","Reduzir a espera"],
    opsTargetLoad: ["按约 {n}% 的车辆载客率估算配车。目标越低，预留空位越多。","依約 {n}% 的車輛載客率估算配車。目標越低，預留空位越多。","Aim for about {n}% occupancy. Lower targets allow more spare room.","Etwa {n} % Auslastung anstreben. Niedrigere Werte lassen mehr Platz frei.","Целевая заполняемость около {n}%. Меньшее значение оставляет больше свободных мест.","목표 차량 탑승률은 약 {n}%입니다. 목표가 낮을수록 차량에 여유 공간이 늘어납니다.","乗車率の目標は約 {n}% です。低くすると車内にゆとりができます。","Busque uma ocupação de cerca de {n}%. Metas menores deixam mais espaço livre."],
    opsLineShare: ["需求 {need} 辆 · 分配 {given} 辆","需求 {need} 輛 · 分配 {given} 輛","Requested {need} buses · Allocated {given}","Bedarf {need} · Zugeteilt {given}","Требуется автобусов {need} · Выделено {given}","필요 {need}대 · 배정 {given}대","必要 {need}台・割り当て {given}台","Ônibus necessários {need} · Alocados {given}"],
    opsDispatchOff: ["目前没有可自动调车的线路。请在自动化开关或线路操作中选择按客流增减。","目前沒有可自動調車的路線。請在自動化開關或路線操作中選擇按客流增減。","No adaptive lines. Choose adaptive dispatch in Automation or Line actions.","Keine Linie mit bedarfsgerechter Zuteilung. Aktivieren Sie sie unter „Automatik“ oder in den Linienaktionen.","Нет линий с распределением по спросу. Включите его в автоматике или в действиях для линии.","수요에 따라 배차하는 노선이 없습니다. 자동화나 노선 관리에서 해당 배차를 켜세요.","需要に応じて配車する路線がありません。自動化または路線の操作から有効にしてください。","Nenhuma linha em modo adaptativo. Ative o modo em Automação ou nas ações da linha."],
    opsLowMode: ["客流持续偏低时","客流持續偏低時","When ridership stays low","Wenn das Fahrgastaufkommen anhaltend niedrig bleibt","При длительном низком пассажиропотоке","이용객 수가 계속 적을 때","利用が少ない状態が続くとき","Quando o fluxo de passageiros continuar baixo"],
    opsIgnore: ["不处理","不處理","Do nothing","Keine Maßnahme","Ничего не делать","조치하지 않음","対処しない","Não intervir"],
    opsWarn: ["只提醒","只提醒","Notify only","Nur Hinweis","Только уведомлять","알림만 받기","通知のみ","Apenas notificar"],
    opsReduce: ["自动减车","自動減車","Reduce vehicles","Weniger Busse einsetzen","Сократить число автобусов","자동 감차","減便","Reduzir o número de ônibus"],
    opsReplace: ["减车并检查能否撤线","減車並檢查能否撤線","Reduce and review for withdrawal","Busse reduzieren und mögliche Linienlöschung prüfen","Сократить число автобусов и проверить возможность снятия линии","감차 후 노선 폐지 검토","減便し、路線の廃止を検討","Reduzir a frota e avaliar a remoção"],
    opsLow0: ["保留记录，不执行低客流处理。已开启的按客流调车仍会运行。","保留記錄，不執行低客流處理。已開啟的按客流調車仍會執行。","Log low ridership without taking action. Demand-based dispatch stays active if enabled.","Geringes Fahrgastaufkommen wird nur protokolliert. Die bedarfsgerechte Fahrzeugzuteilung läuft weiter, sofern sie aktiviert ist.","При низком пассажиропотоке ведётся только учёт. Если включён выпуск по спросу, он продолжит работать.","이용객이 적은 노선을 기록만 하고 별도 조치하지 않습니다. 수요에 따른 배차가 켜져 있으면 계속 작동합니다.","記録のみを行い、利用が少なくても対策は取りません。需要に応じた配車が有効な場合は継続します。","Apenas registra o baixo fluxo de passageiros. O ajuste da frota conforme o fluxo de passageiros continua se estiver ativado."],
    opsLow1: ["只列出需要关注的线路，交给你决定。","只列出需要關注的路線，交給你決定。","Flag lines for your review only.","Nur betroffene Linien anzeigen. Sie entscheiden über weitere Schritte.","Только показывать линии, требующие внимания. Решение за вами.","확인이 필요한 노선만 표시합니다. 조치는 직접 결정하세요.","対応が必要な路線だけを表示します。対応はプレイヤーが決めます。","Apenas mostra as linhas que exigem atenção. Você decide o que fazer."],
    opsLow2: ["仅对按客流调车的线路减车，客流恢复后再加车。","僅對按客流調車的路線減車，客流恢復後再加車。","Trim adaptive fleets only. Restore service when demand returns.","Nur bei bedarfsgerecht betriebenen Linien Busse reduzieren und bei wieder steigendem Fahrgastaufkommen erneut hinzufügen.","Сокращает число автобусов только на линиях с распределением по спросу. При восстановлении пассажиропотока автобусы добавляются снова.","수요에 따라 배차하는 노선만 감차합니다. 수요가 회복되면 운행 수준을 복원합니다.","需要に応じて配車する路線だけ減便します。需要が戻ったら運行本数を戻します。","Reduz apenas a frota das linhas em modo adaptativo. Restabelece a frota quando o fluxo de passageiros se recuperar."],
    opsLow3: ["按客流调车的线路先减车。另一条线能按原顺序接替全部站点，才考虑撤线。","按客流調車的路線先減車。另一條線能按原順序接替全部站點，才考慮撤線。","Reduce adaptive fleets first. Consider withdrawal only if another line serves every stop in the same order.","Bei bedarfsgerecht betriebenen Linien zuerst Busse reduzieren. Eine Löschung nur prüfen, wenn eine andere Linie alle Haltestellen in derselben Reihenfolge bedient.","Сначала сократить число автобусов на линиях с распределением по спросу. Закрытие возможно, только если другая линия обслуживает все остановки в том же порядке.","수요에 따른 배차 노선을 먼저 감차합니다. 다른 노선이 모든 정류장에 같은 순서로 정차할 때만 노선 폐지를 검토합니다.","需要に応じて配車する路線はまず車両数を減らします。同じ順序ですべてのバス停に停車する別路線がある場合に限り、廃止を検討します。","Primeiro reduz a frota das linhas em modo adaptativo. Só avalia a remoção se outra linha atender a todos os pontos na ordem original."],
    opsAutoRemove: ["允许自动撤线","允許自動撤除路線","Allow automatic line removal","Automatische Linienlöschung erlauben","Разрешить автоматическое закрытие линий","노선 자동 폐지 허용","路線の自動廃止を許可","Permitir a remoção automática de linhas"],
    opsRemoveNote: ["只有已授权自动撤线、按客流调车的线路才会被撤除。同一替代线需通过 12 次连续检查。面板必须关闭，原线路车上和站台均无人。撤线不可撤销，公交站会保留。","只有已授權自動撤除、依客流配車的路線才會被撤除。同一替代路線須通過 12 次連續檢查。面板必須關閉，原路線車上和站牌都沒有乘客。撤除無法復原，公車站會保留。","Automatic line removal applies only to lines with demand-based dispatch and permission to remove them. The same replacement must pass 12 consecutive checks. The panel must be closed and no passengers may be on board or waiting for the original line. Removal is permanent. Bus stops stay.","Nur Linien mit bedarfsgerechter Zuteilung und Erlaubnis zur automatischen Löschung kommen infrage. Dieselbe Ersatzlinie muss 12 Prüfungen in Folge bestehen. Das Fenster muss geschlossen sein, und auf der betroffenen Linie darf niemand mitfahren oder warten. Die Löschung ist endgültig. Die Haltestellen bleiben erhalten.","Автоматически закрываются только линии с распределением автобусов по спросу и разрешением на закрытие. Одна и та же замещающая линия должна пройти 12 проверок подряд. Панель должна быть закрыта, а на исходной линии не должно быть пассажиров ни в автобусах, ни среди ожидающих именно эту линию. Закрытие необратимо. Остановки сохраняются.","수요에 따른 배차와 자동 폐지가 모두 허용된 노선에만 적용됩니다. 같은 대체 노선이 연속 12회 점검을 통과해야 합니다. 창이 닫혀 있어야 하며 기존 노선에 탑승 중인 승객이나 이 노선을 기다리는 승객이 없어야 합니다. 노선은 영구 삭제되며 정류장은 유지됩니다.","需要に応じた配車と自動廃止を有効にした路線だけが対象です。同じ代替路線が 12 回連続で確認を通過する必要があります。画面が閉じられ、元の路線に乗客も待ち客もいないときに実行します。廃止は取り消せません。バス停は残ります。","A remoção automática só se aplica às linhas com frota ajustada à demanda e permissão para excluir a linha. A mesma linha substituta precisa passar por 12 verificações consecutivas. O painel precisa estar fechado e a linha original não pode ter passageiros embarcados nem esperando nos pontos. A exclusão é permanente. Os pontos de ônibus ficam."],
    opsPartial: ["关闭自动撤线时只提出撤线建议，需逐条确认永久撤除。","關閉自動撤線時只提出撤線建議，須逐條確認永久撤除。","When automatic withdrawal is off, the mod only suggests removals. Confirm permanent removal of each line separately.","Ist die Option deaktiviert, schlägt die Mod nur Löschungen vor. Bestätigen Sie die endgültige Löschung jeder Linie einzeln.","Если автоматическое закрытие линий отключено, мод лишь предлагает их удалить. Окончательное удаление каждой линии нужно подтвердить отдельно.","노선 자동 폐지를 끄면 노선 폐지는 제안만 하며, 노선별로 직접 확정해야 영구 폐지됩니다.","自動廃止を無効にした場合、MODは路線の廃止を提案するだけです。完全に削除するには、路線ごとに確定してください。","Quando a remoção automática está desativada, o mod apenas sugere remoções. Confirme separadamente a exclusão definitiva de cada linha."],
    opsAllow: ["同意自动撤线","同意自動撤線","Allow automatic withdrawal","Automatische Linienlöschung zulassen","Разрешить автоматическое закрытие линии","자동 노선 폐지 허용","路線の自動廃止を許可","Permitir remoção automática da linha"],
    opsHour: ["{n} 小时","{n} 小時","{n} h","{n} Std.","{n} ч","{n}시간","{n} 時間","{n} h"],
    opsWindow: ["观察多久","觀察多久","Review period","Überprüfungszeitraum","Период обзора","이용률 검토 기간","利用状況を確認する期間","Período de revisão"],
    opsGrace: ["新线保护时间","新線保護時間","New line protection","Schutzfrist für neue Linien","Период защиты новых линий","신규 노선 보호 기간","新規路線の保護期間","Período de proteção de novas linhas"],
    opsThreshold: ["平均载客率低于（%）","平均載客率低於（%）","Average occupancy below (%)","Mittlere Fahrzeugauslastung unter (%)","Средняя заполняемость ниже (%)","평균 차량 탑승률 미만 기준 (%)","この平均乗車率を下回る路線（%）","Ocupação média abaixo de (%)"],
    opsHourHint: ["按游戏内正常运营时间计算。断路、没有车或容量未知的记录不计。","按遊戲內正常營運時間計算。斷路、沒有車或容量未知的記錄不計。","Counts time in service. Broken routes, missing vehicles and unknown capacities are excluded.","Nur reguläre Betriebszeit im Spiel zählt. Messungen bei unterbrochenem Fahrweg, ohne Busse oder mit unbekannter Kapazität entfallen.","Учитывается только игровое время штатной работы. Замеры при разрыве пути, отсутствии автобусов или неизвестной вместимости не учитываются.","게임 내 정상 운행 시간만 집계합니다. 경로가 끊겼거나 차량이 없거나 정원을 알 수 없는 기록은 제외합니다.","ゲーム内で正常に運行した時間だけを数えます。経路が途切れた場合、車両がない場合、定員が不明な場合の記録は除きます。","Conta apenas o tempo de operação normal no jogo. Ignora medições com trajeto interrompido, sem ônibus ou com capacidade desconhecida."],
    opsOccHint: ["车辆载客率是车上人数占车辆总容量的比例。不符合设定的峰值载客率或候车、拥挤采样占比限制的线路不列入低客流处理。","車輛載客率是車上人數占車輛總容量的比例。不符合設定的峰值載客率或候車、壅擠取樣占比限制的路線不列入低客流處理。","Vehicle occupancy is the share of passenger capacity in use. Low-ridership review excludes lines that fail the configured peak-occupancy or waiting/crowding sample limits.","Die Fahrzeugauslastung ist der Anteil der belegten Plätze an der Gesamtkapazität. Linien, die den eingestellten Grenzwert für die Spitzenauslastung oder den Höchstanteil der Messungen mit Wartenden oder Überfüllung nicht einhalten, werden von der Prüfung auf geringes Fahrgastaufkommen ausgenommen.","Заполняемость автобуса — это доля его вместимости, занятая пассажирами. Линии, не удовлетворяющие заданному ограничению пиковой заполняемости или ограничению доли замеров с ожиданием пассажиров либо высокой заполняемостью, исключаются из проверки низкого пассажиропотока.","차량 탑승률은 차량의 전체 정원에 대한 차내 승객 수의 비율입니다. 설정한 최고 탑승률 기준 또는 대기 승객이나 혼잡이 기록된 표본의 비율 제한을 충족하지 못하는 노선은 저이용 노선 검토 대상에서 제외됩니다.","乗車率は、車両の定員に対する乗客数の割合です。設定した最大乗車率の制限や、待ち客・混雑が観測された回の割合の制限を満たさない路線は、利用の少ない路線の見直し対象から外れます。","A ocupação é a proporção da capacidade total dos ônibus usada pelos passageiros. A análise de baixo fluxo exclui as linhas que não atendam aos limites configurados de ocupação máxima ou de proporção de amostras com espera ou lotação excessiva."],
    opsTune: ["调整评估时间和载客率","調整評估時間與載客率","Adjust periods and occupancy","Zeitraum und Auslastung anpassen","Настроить период оценки и заполняемость","평가 기간 및 탑승률 조정","評価期間と乗車率を調整","Ajustar período e ocupação"],
    opsSaveReview: ["保存评估条件","儲存評估條件","Save criteria","Kriterien speichern","Сохранить критерии","검토 기준 저장","基準を保存","Salvar critérios"],
    opsHourBounds: ["评估 6–168 小时，新线保护 0–168 小时，平均载客率 1–100%，其余 0–100%。","評估 6–168 小時，新線保護 0–168 小時，平均載客率 1–100%，其餘 0–100%。","Review 6–168 h, new lines protected for 0–168 h. Mean load 1–100%, other values 0–100%.","Prüfung 6–168 Std., Schutz 0–168 Std., Mittelwert 1–100 %, sonst 0–100 %.","Оценка 6–168 ч, защита 0–168 ч, средняя загрузка 1–100 %, остальное 0–100 %.","평가 6–168시간, 신규 노선 보호 0–168시간, 평균 차량 탑승률 1–100%, 기타 0–100%.","評価 6–168 時間、新線保護 0–168 時間、平均乗車率 1–100%、他は 0–100%。","Avaliação: 6–168 h; proteção de novas linhas: 0–168 h; ocupação média: 1–100%; demais critérios: 0–100%."],
    opsFlagged: ["需要关注的线路 · {n} 条","需要關注的路線 · {n} 條","Lines to review · {n}","Linien zur Überprüfung · {n}","Линий для проверки: {n}","검토할 노선 {n}개","要確認の路線 · {n} 本","Linhas para revisar · {n}"],
    opsNone: ["暂时没有符合条件的线路。","暫時沒有符合條件的路線。","No eligible lines yet.","Derzeit erfüllt keine Linie die Kriterien.","Пока нет линий, соответствующих условиям.","현재 조건에 맞는 노선이 없습니다.","現在、条件に合う路線はありません。","Nenhuma linha atende aos critérios no momento."],
    opsCheckOne: ["查看 {n} 路","檢視 {n} 路","Review line {n}","Linie {n} prüfen","Проверить линию {n}","{n}번 노선 보기","路線 {n} を確認","Ver linha {n}"],
    opsOccupancy: ["平均载客率 {avg}%，峰值 {peak}%","平均載客率 {avg}%，最高 {peak}%","Average occupancy {avg}% · Peak {peak}%","Mittlere Auslastung {avg} % · Spitze {peak} %","Средняя заполняемость {avg} %, пиковая {peak} %","평균 차량 탑승률 {avg}% · 최고 {peak}%","平均乗車率 {avg}%・最高 {peak}%","Ocupação média {avg}% · Pico {peak}%"],
    opsWaiting: ["有效记录 {now}/{total} 次 · 约每 11 分钟一次","有效記錄 {now}/{total} 次 · 約每 11 分鐘一次","Valid readings {now}/{total} · About every 11 game minutes","Gültige Messungen {now}/{total} · Etwa alle 11 Spielminuten","Учтено замеров {now}/{total} · Примерно раз в 11 игровых минут","유효 기록 {now}/{total}회 · 게임 시간 약 11분마다 측정","有効な記録 {now}/{total}回・ゲーム内で約11分ごとに記録","Medições válidas {now}/{total} · A cada 11 minutos de jogo, aproximadamente"],
    opsGuard: ["新线保护中","新線保護中","New line protected","Neue Linie geschützt","Новая линия защищена","신규 노선 보호 중","新規路線を保護中","Nova linha protegida."],
    opsProtected: ["已保留。没有合适的替代线，或本线受保护。","已保留。沒有合適的替代線，或本線受保護。","Retained. No suitable replacement or protected.","Linie bleibt bestehen. Sie ist geschützt oder es gibt keinen geeigneten Ersatz.","Линия сохранена. Она защищена или подходящей замены нет.","노선을 유지합니다. 보호 중이거나 적합한 대체 노선이 없습니다.","路線は維持されます。保護中か、適切な代替路線がありません。","A linha foi mantida. Ela está protegida ou não há substituta adequada."],
    opsAlternative: ["{n} 路按同一方向覆盖本站序，票价不高于本线。","{n} 路以相同方向及順序停靠這些站，且票價相同或較低。","Line {n} serves these stops in the same direction and order, at the same or lower fare.","Linie {n} bedient diese Haltestellen in derselben Reihenfolge und Fahrtrichtung zum gleichen oder einem niedrigeren Fahrpreis.","Линия {n} обслуживает эти остановки в том же направлении и порядке по тому же или более низкому тарифу.","{n}번 노선이 같은 방향과 순서로 모든 정류장에 정차하며, 운임은 같거나 더 낮습니다.","路線 {n} は、同じ順序ですべての停留所に停車し、運賃は同額以下です。","A linha {n} atende a esses pontos na mesma ordem e direção, com tarifa igual ou menor."],
    opsRetire: ["撤除本线","刪除路線","Remove line","Linie löschen","Закрыть линию","이 노선 폐지","この路線を廃止","Remover a linha"],
    opsRetireConfirm: ["永久删除 {n} 路？公交站会保留。此操作无法撤销。","要永久刪除 {n} 路嗎？公車站會保留。這項操作無法復原。","Permanently remove line {n}? Its bus stops will stay. This cannot be undone.","Linie {n} endgültig löschen? Die Haltestellen bleiben erhalten. Dies lässt sich nicht rückgängig machen.","Удалить линию {n} навсегда? Остановки останутся. Отменить удаление нельзя.","{n}번 노선을 영구 삭제할까요? 정류장은 유지됩니다. 삭제 후에는 되돌릴 수 없습니다.","路線 {n} を完全に削除しますか？ バス停は残ります。この操作は取り消せません。","Remover a linha {n} permanentemente? Os pontos de ônibus serão mantidos. Não é possível desfazer esta ação."],
    opsEmpty: ["需等本线车内及站点候车乘客均为零才能撤线。","須等本路線車上與候車的乘客人數均為零，才能撤除路線。","Wait until no passengers are on board or waiting for this line.","Warten Sie, bis sich keine Fahrgäste mehr in den Bussen dieser Linie befinden und niemand mehr auf diese Linie wartet.","Дождитесь, пока в автобусах этой линии и среди ожидающих её на остановках не останется пассажиров.","이 노선에 탑승 중이거나 이 노선을 기다리는 승객이 모두 없어야 폐지할 수 있습니다.","この路線の車内に乗客がいなくなり、この路線の待ち客もいなくなるまで待ってください。","Aguarde até que não haja passageiros a bordo dos ônibus desta linha nem passageiros esperando por ela."],
    opsUseCity: ["按全市设置","按全市設定","Use city rules","Stadtregeln verwenden","Используйте городские правила","시 전체 기준 적용","市全体の設定に従う","Use as regras da cidade."],
    opsStatus: ["本线低客流处理","本線低客流處理","Low ridership on this line","Maßnahmen bei geringem Fahrgastaufkommen auf dieser Linie","Действия при низком пассажиропотоке на этой линии","이 노선의 낮은 이용객 수에 대한 조치","この路線の利用低迷","Tratamento do baixo fluxo de passageiros nesta linha"],
    opsOwnTip: ["手动配车优先。已锁定、单独定价、固定配车的线路及枢纽专线不会自动撤除。","手動配車優先。已鎖定、個別定價、固定配車的路線及接駁專線不會自動撤除。","Manual fleets take priority. Locked lines, custom fares, fixed fleets and hub lines are never automatically withdrawn.","Manuell festgelegte Fahrzeugzahlen haben Vorrang. Gesperrte Linien, Linien mit eigenem Fahrpreis oder fester Fahrzeugzahl sowie alle Zubringer zu Verkehrsknoten werden nicht automatisch gelöscht.","Ручное назначение автобусов имеет приоритет. Автоматика не закрывает заблокированные линии, линии с собственным тарифом или фиксированным числом автобусов и линии к пересадочным узлам.","수동 배차가 우선합니다. 잠긴 노선, 개별 운임을 쓰는 노선, 고정 배차 노선, 교통 거점 연결 노선은 자동 폐지되지 않습니다.","手動の配車設定が優先されます。保護中の路線、個別運賃や固定車両数を設定した路線、交通拠点への連絡路線は自動廃止の対象外です。","A frota definida manualmente tem prioridade. Linhas bloqueadas, com tarifa própria ou frota fixa, e linhas de ligação a terminais ficam fora da remoção automática."],
    opsOn: ["开启","開啟","Enable","Ermöglichen","Включить","켜기","有効にする","Ativar"],
    opsOff: ["关闭","關閉","Disable","Deaktivieren","Отключить","끄기","無効にする","Desativar"],
    opFuture: ["已保存新线路票价。","已儲存新路線票價。","New line fare saved.","Der Fahrpreis für neue Linien wurde gespeichert.","Тариф для новых линий сохранён.","새 노선에 적용할 운임을 저장했습니다.","新線運賃保存","Tarifa das novas linhas salva."],
    opFares: ["已提交改价，请查看游戏确认结果。","已提交改價，請檢視遊戲確認結果。","Fare changes submitted. Check confirmation below.","Fahrpreisänderungen übermittelt. Die Bestätigung steht unten.","Изменения тарифов отправлены. Состояние подтверждения указано ниже.","운임 변경을 요청했습니다. 아래에서 적용 여부를 확인하세요.","運賃の変更を送信しました。下で反映状況を確認してください。","Alterações de tarifa enviadas. Confira a confirmação abaixo."],
    opSaved: ["已保存","已儲存","Saved","Gespeichert","Сохранено","저장됨","保存済み","Salvo."],
    opChecking: ["正在复核替代线路","正在複核替代路線","Checking replacement","Ersatzüberprüfung","Проверка замены","대체 노선 확인 중","代替路線を確認中","Verificando substituição."],
    opInvalid: ["未应用。请核对范围，或先结束试运行和待确认的改价。","設定未套用。請確認可填的範圍，或先完成試營運及尚未確認的改價。","Not applied. Check the range or finish pending trials and price changes.","Nicht übernommen. Prüfen Sie die zulässigen Werte oder schließen Sie offene Probebetriebe und ausstehende Fahrpreisänderungen ab.","Изменение не применено. Проверьте допустимые значения или завершите испытания и незавершённые изменения тарифа.","적용하지 못했습니다. 입력 범위를 확인하거나 진행 중인 시험 운행과 운임 변경을 마치세요.","設定を適用できませんでした。入力範囲を確認するか、進行中の試験や運賃変更を完了してください。","A alteração não foi aplicada. Verifique os limites ou conclua os testes e ajustes de tarifa pendentes."],
    opBusy: ["正在规划或试运行，请完成后再操作。","請完成目前的規劃或試營運後再繼續。","Finish planning or the trial before continuing.","Schließen Sie zuerst die Planung oder den Testbetrieb ab.","Сначала завершите планирование или пробную эксплуатацию.","먼저 계획 계산이나 시험 운행을 마치세요.","先に計画または試験運行を終えてください。","Termine o planejamento ou o teste antes de continuar."],
    opChanged: ["线路状态已变化，请重新确认。","路線狀態已變化，請重新確認。","Lines changed. Review and confirm again.","Linien geändert. Überprüfen und bestätigen Sie erneut.","Линии изменились. Проверьте их и подтвердите ещё раз.","노선이 변경되었습니다. 목록을 다시 확인하고 확정하세요.","路線の状態が変わりました。もう一度確認してから確定してください。","As linhas mudaram, revisem e confirmem novamente."],
    opRemoved: ["重复线路已删除，公交站保留。","重複路線已刪除，公車站保留。","Duplicate line removed. Stops retained.","Doppelte Linie eingestellt. Haltestellen bleiben bestehen.","Дублирующая линия снята. Остановки сохранены.","중복 노선을 폐지했습니다. 정류장은 유지됩니다.","重複する路線を廃止しました。停留所は残ります。","Linha duplicada removida. Os pontos foram mantidos."],
    opUnsafe: ["线路仍有人乘坐、候车或缺少可靠替代，已保留。","路線仍有人乘坐、候車或缺少可靠替代，已保留。","Line retained. Riders, queues or no reliable alternative.","Linie bleibt bestehen. Es gibt Fahrgäste, Wartende oder keinen verlässlichen Ersatz.","Линия сохранена. Есть пассажиры, очереди или нет надёжной замены.","노선을 유지합니다. 승객이나 대기 인원이 있거나 확실한 대체 노선이 없습니다.","路線を維持します。乗客や待ち客がいるか、確実な代替がありません。","Linha mantida. Ainda há passageiros ou filas, ou não há alternativa confiável."],
    opsCriteria: ["评估 {h} 小时，新线保护 {p} 小时，平均载客率低于 {v}%。","評估 {h} 小時，新線保護 {p} 小時，平均載客率低於 {v}%。","Review {h} h · Protect {p} h · Below {v}% occupancy","Prüfzeitraum {h} Std. · Schutzfrist {p} Std. · mittlere Auslastung unter {v} %","Оценка {h} ч · Защита новых линий {p} ч · Средняя заполняемость ниже {v}%","평가 {h}시간 · 신규 노선 보호 {p}시간 · 평균 차량 탑승률 {v}% 미만","評価期間 {h} 時間 · 新規路線の保護期間 {p} 時間 · 平均乗車率 {v}% 未満","Revisão {h} h · Proteja {p} h · Abaixo {v}% de ocupação"],
    opsOnlyReview: ["要允许自动撤线，还需在全市低客流设置中单独开启。","要允許自動撤線，還需在全市低客流設定中單獨開啟。","Automatic withdrawal also requires city permission.","Die automatische Linienlöschung muss außerdem in den stadtweiten Einstellungen für Linien mit niedrigem Fahrgastaufkommen erlaubt sein.","Для автоматического закрытия линии нужно также включить разрешение в общегородских настройках низкого пассажиропотока.","자동으로 노선을 폐지하려면 시 전체 설정에서 자동 폐지를 허용해야 합니다.","路線を自動で廃止するには、市全体の利用が少ない路線に関する設定でも、自動廃止を許可する必要があります。","A remoção automática também precisa ser ativada nas configurações de baixo fluxo de passageiros da cidade."],
    opsDeficit: ["运力不足","運力不足","Fleet shortage","Zu wenige Busse","Нехватка автобусов","버스 부족","車両不足","Falta de ônibus"],
    opsFull: ["计划可满足","計劃可滿足","Within capacity","Busse reichen aus","Автобусов достаточно","차량 수 충분","必要台数を確保","Frota suficiente"],
    opsDefault: ["当前全市票价 {p}","當前全市票價 {p}","Current city fare {p}","Aktueller Stadttarif {p}","Текущий городской тариф {p}","현재 시 공통 운임 {p}","現在の市共通運賃 {p}","Tarifa atual da cidade {p}"],
    opsSelected: ["现有线路","現有路線","Existing lines","Vorhandene Linien","Существующие линии","기존 노선","既存路線","Linhas existentes."],
    opsScope: ["适用范围","適用範圍","Apply to","Anwendungsbereich","Применить к","적용 범위","適用範囲","Aplicar a"],
    opsReviewName: ["按需求自动调车","按需求自動調車","Adaptive dispatch","Bedarfsgerechte Fahrzeugzuteilung","Распределение по спросу","수요 기반 배차","需要に応じた配車","Ajuste de frota conforme o fluxo de passageiros"],
    opsLowTitle: ["载客率低","載客率低","Low occupancy","Geringe Fahrzeugauslastung","Низкая заполняемость","낮은 차량 탑승률","乗車率が低い","Baixa ocupação"],
    opsMore: ["需要增建线路或调整站序，可在“自动化开关”中分别开启。","需要增建路線或調整站序，可在“自動化開關”中分別開啟。","Enable automatic line additions or stop-order adjustments separately in Automation.","Vorschläge für neue Linien und Verbesserungen bestehender Linien lassen sich unter „Automatik einstellen“ separat aktivieren.","Включите предложения и усовершенствования маршрута отдельно в автоматизации.","노선 추가 또는 정차 순서 조정을 원하면 자동 운영 설정에서 각각 켤 수 있습니다.","新路線の提案と路線の改善は、自動化画面で別々に有効にできます。","Ative separadamente a criação automática de linhas e os ajustes na ordem dos pontos em Automação."],
    nativeOpen: ["在游戏中打开 {n} 路","在遊戲中開啟 {n} 路","Open line {n} in game","Linie {n} im Spiel öffnen","Открыть линию {n} в игре","게임에서 {n}번 노선 열기","ゲーム内で路線 {n} を開く","Abrir a linha de ônibus {n} no jogo"],
    nativeWait: ["正在打开…","正在開啟…","Opening…","Wird geöffnet…","Открывается…","여는 중…","開いています…","Abrindo…"],
    nativeFailed: ["游戏暂未选中这条线，请重新选择。","遊戲暫未選中這條線，請重新選擇。","Select the line again.","Linie erneut auswählen.","Выберите линию ещё раз.","게임에서 아직 이 노선을 선택하지 못했습니다. 다시 선택하세요.","路線をもう一度選んでください。","Selecione a linha novamente."],
    toolsHub: ["选择机场、客运港口或火车站作终点","選擇機場、客運港口或火車站作終點","Choose a passenger hub as a terminal","Wählen Sie einen Personenverkehrsknoten (Flughafen, Passagierhafen oder Bahnhof) als Endpunkt.","Выберите аэропорт, пассажирский порт или вокзал в качестве конечного пункта.","공항, 여객 항구 또는 기차역을 종점으로 선택하세요.","空港・旅客港・鉄道駅などの交通拠点を終点に選択","Escolha um terminal de passageiros (aeroporto, porto ou estação ferroviária)"],
    toolsClean: ["移除线路或站牌，执行前需确认","移除路線或站牌，執行前需確認","Remove lines or stops after confirmation","Linien oder Haltestellen nach Bestätigung löschen","Удалить линии или остановки после подтверждения","확인 후 노선 또는 정류장 삭제","確認後に路線や停留所を削除","Excluir linhas ou pontos após confirmação"],
    toolsCoverage: ["查看覆盖和未服务的出行","檢視涵蓋與未服務的出行","View coverage and missed trips","Abdeckung und nicht bediente Fahrten ansehen","Посмотреть охват и необслуженные поездки","수요 충족률과 연결되지 않은 통행 보기","カバー範囲と未対応の移動を表示","Ver a cobertura e as viagens não atendidas"],
    lineBusy: ["正在规划，完成后可修改。","規劃完成後可修改。","Editing resumes after planning.","Nach der Planung kann wieder bearbeitet werden.","Редактирование доступно после расчёта.","계획 계산이 끝나면 편집할 수 있습니다.","計画の計算後に編集できます。","A edição volta após o planejamento."],
    lineTrial: ["这条线正在试运行，请先决定去留。","這條線正在試營運，請先決定去留。","Finish this trial before editing service.","Beenden Sie den Testbetrieb dieser Linie, bevor Sie den Betrieb bearbeiten.","Завершите пробную эксплуатацию этой линии перед изменением обслуживания.","운행 설정을 바꾸기 전에 이 노선의 시험 운행을 마치세요.","運行設定を変更する前に、この路線の試験運行を終えてください。","Conclua a operação em teste desta linha antes de editar o serviço."],
    serviceProtection: ["已保护 · 可改票价和固定配车","已保護 · 可手動改票價和固定配車","Protected · manual targets and fares available","Geschützt · Feste Buszahl und Fahrpreis einstellbar","Защищена · Доступны фиксированный парк и тариф","보호된 노선 · 고정 배차와 운임 변경 가능","保護中 · 台数と運賃は手動設定可","Protegida · Frota fixa e tarifa disponíveis"],
    serviceHold: ["请在「线路操作」中解锁或确认改动。","啟用自動調度前，先在「路線操作」解除保護或確認改動。","Unlock or accept edits in Line actions to enable scheduling.","Heben Sie den Schutz auf oder übernehmen Sie die Änderungen in den Linienaktionen, um die Planung zu aktivieren.","Снимите защиту или примите изменения в действиях с линией, чтобы настроить расписание.","배차 계획을 설정하려면 노선 관리에서 보호를 해제하거나 노선 변경을 승인하세요.","運行計画を設定するには、路線の操作で保護を解除するか、変更内容を承認してください。","Remova a proteção ou aceite as alterações nas ações da linha para habilitar a programação."],
    serviceExternal: ["请先在游戏中解除其他配车策略。","請先在遊戲中解除其他配車設定。","Clear the other fleet policy in game first.","Heben Sie zuerst die andere Fahrzeugregel für diese Linie im Spiel auf.","Сначала отключите в игре другое правило, задающее число автобусов на этой линии.","게임에서 이 노선에 적용된 다른 배차 설정을 먼저 해제하세요.","この路線に適用されている別の車両数設定を、先にゲーム側で解除してください。","Desative primeiro, no jogo, a outra regra de frota desta linha."],
    serviceFixed: ["已固定配车，解除后可按时段调车。","已固定配車，解除後可按時段調車。","Clear the fixed target to schedule service.","Löschen Sie das festgelegte Ziel, um den Service zu planen.","Чтобы настроить движение по времени суток, отмените фиксированное число автобусов.","고정 배차가 설정되어 있습니다. 고정을 해제하면 시간대별 배차를 설정할 수 있습니다.","固定配車中です。固定台数の設定を解除すると時間帯別に配車できます。","Remova a frota fixa para programar a distribuição de ônibus."],
    saveFixed: ["应用配车","套用配車","Apply fleet","Feste Fahrzeugzahl übernehmen","Применить число автобусов","고정 배차 적용","固定車両数を適用","Aplicar frota fixa"],
    lineRange: ["请输入 {min}–{max} 的整数。","請輸入 {min}–{max} 的整數。","Enter a whole number from {min} to {max}.","Geben Sie eine ganze Zahl von {min} bis {max} ein.","Введите целое число от {min} до {max}.","{min}~{max} 범위의 정수를 입력하세요.","{min}～{max} の整数を入力してください。","Digite um número inteiro de {min} a {max}."],
    shortRange: ["可设 {min}–{max} 辆","可設 {min}–{max} 輛","Range {min}–{max} buses","Einstellbar: {min}–{max} Busse","Диапазон {min}-{max} автобусов","설정 범위 {min}~{max}대","設定できる範囲：{min}～{max} 台","De {min} a {max} ônibus"],
    trialWait: ["先完成当前试运行","先完成目前試營運","Finish the current trial first","Zuerst den laufenden Testbetrieb abschließen","Сначала завершите текущее испытание","현재 시험 운행을 먼저 마치세요","先に進行中の試験運行を終える","Conclua primeiro o teste em andamento"],
    lineMissing: ["游戏正在计算线路，稍后可调整配车。","遊戲正在計算路線，稍後可調整配車。","Waiting for route calculation.","Warten auf Routenberechnung.","В ожидании расчёта маршрута.","게임에서 노선 경로를 계산 중입니다. 계산이 끝나면 배차를 조정할 수 있습니다.","経路計算を待ちます。","Esperando o cálculo da rota."],
    dispatchNote: ["固定后暂停本线自动调车。","固定後暫停本線自動調車。","Overrides automatic dispatch.","Hat Vorrang vor der automatischen Fahrzeugzuteilung.","Имеет приоритет над автоматическим распределением автобусов.","이 설정은 자동 배차보다 우선합니다.","自動配車より優先されます。","Tem prioridade sobre o ajuste automático da frota."],
    autoImprove: ["线路自我优化","路線自我最佳化","Line optimization","Linien verbessern","Улучшение линий","노선 개선","路線の改善","Melhorar linhas"],
    autoImproveTitle: ["按实测出行调整停靠站","按實測出行調整停靠站","Adapt stops to trips","Halte an erfasste Fahrten anpassen","Настроить остановки по поездкам","기록된 통행에 따라 정차 순서 조정","移動に合わせて停車を見直す","Ajustar as paradas às viagens"],
    autoImproveHelp: ["在已有站台中寻找能接到新客流的站。也会尝试跳过过近、绕行且缺少需求的站，保留站台。","在已有站臺中尋找能接到新客流的站。也會嘗試跳過過近、繞行且缺少需求的站，保留站臺。","Look for existing stops that could serve additional observed trips. Also try skipping stops that are close to others, cause detours and lack demand. Platforms stay in place.","Sucht unter bestehenden Haltestellen nach solchen, die zusätzliche erfasste Fahrten abdecken können. Versucht auch, Halte ohne Nachfrage zu überspringen, wenn sie nahe an anderen Haltestellen liegen und Umwege verursachen. Die Haltestellen bleiben bestehen.","Ищет среди существующих остановок те, которые могут обслужить дополнительные зафиксированные поездки. Также может предложить пропуск остановок, расположенных слишком близко к соседним, создающих объезд и не имеющих спроса. Сами остановки остаются на месте.","기록된 통행 수요를 연결할 수 있는 기존 정류장을 찾아 정차하는 방안을 시험합니다. 지나치게 가까우며 우회가 필요하고 수요가 부족한 정류장은 통과하는 방안도 시험합니다. 정류장 시설은 유지합니다.","沿線の新たな移動需要に対応できる既存のバス停を探します。間隔が近すぎ、迂回を伴い、需要が記録されていないバス停は通過することも検討します。バス停自体は残します。","Busca pontos existentes que atendam a novos fluxos de passageiros registrados. Também tenta pular pontos muito próximos, que causam desvios e não têm demanda registrada. Os pontos físicos são mantidos."],
    autoStructure: ["线网结构优化","線網結構最佳化","Network optimization","Liniennetz verbessern","Улучшение сети","노선망 개선","路線網の改善","Melhorar a rede"],
    autoStructureTitle: ["合并重复线，拆分长线","合併重複線，拆分長線","Merge or split lines","Doppelte Linien zusammenlegen, lange Linien teilen","Объединять дублирующие линии и делить длинные","중복 노선 통합 및 장거리 노선 분할","重複路線を統合し、長い路線を分割","Unir linhas duplicadas e dividir linhas longas"],
    autoStructureHelp: ["两条线路同向、站序兼容、票价相同，且共用站点至少 3 个并占较长线路站点数的至少 60%，才考虑合并。长线持续排队时，尝试拆成两条共用换乘站的环线。","兩條路線同向、站序相容、票價相同，且共用站點至少 3 個並占較長路線站點數的至少 60%，才考慮合併。長路線持續排隊時，嘗試拆成兩條共用轉乘站的環線。","Consider merging lines only if they run in the same direction, have compatible stop orders and equal fares, and share at least 3 stops representing at least 60% of the longer line's stops. Try splitting long lines with persistent queues into two loops sharing a transfer stop.","Eine Zusammenlegung wird nur bei gleichem Fahrpreis und mindestens drei gemeinsamen Haltestellen in gleicher Fahrtrichtung mit kompatibler Haltereihenfolge geprüft. Die gemeinsamen Haltestellen müssen mindestens 60 % der Haltestellen der Linie mit mehr Halten ausmachen. Bei anhaltenden Warteschlangen auf langen Linien wird versucht, sie in zwei Ringlinien mit einer gemeinsamen Umsteigehaltestelle zu teilen.","Рассматривает объединение линий с одинаковым тарифом, если у них не менее трёх общих остановок, составляющих не менее 60% остановок линии с бо́льшим их числом, и порядок и направление общих остановок совпадают. При устойчивых очередях на длинной линии пробует разделить её на две кольцевые линии с общей пересадочной остановкой.","운임이 같고 공통 정류장이 최소 세 곳이며 그 수가 긴 노선의 전체 정류장 수의 60% 이상이고 정차 방향과 순서가 일치할 때만 통합을 검토합니다. 장거리 노선의 대기열이 지속되면 공통 환승 정류장이 있는 두 순환 노선으로 나누는 방안을 시험합니다.","停車回数が多い方の路線を基準に、共通するバス停が3か所以上かつ60%以上あり、共通のバス停の停車順と方向が一致し、停車順を矛盾なく統合でき、運賃も同じ場合に統合を検討します。待ち客が継続して発生する長い路線は、共通の乗換バス停を持つ2つの循環路線に分割できるか検討します。","Considera unir linhas com a mesma tarifa, no mesmo sentido e com ordem de paradas compatível, que tenham pelo menos três pontos em comum e correspondam a pelo menos 60% das paradas da linha com mais paradas. Quando há filas persistentes numa linha longa, tenta dividi-la em duas linhas circulares com um ponto comum de baldeação."],
    autoRelocate: ["基础设施自我修复","基礎設施自我修復","Stop recovery","Haltestellen wiederherstellen","Восстановление остановок","정류장 복구","停留所の復旧","Restaurar paradas"],
    autoRelocateTitle: ["修复故障站，必要时补建","修復故障站，必要時補建","Replace or build missing stops","Fehlende Haltestellen ersetzen oder neu bauen","Заменить или построить недостающие остановки","문제가 있는 정류장 복구 또는 필요시 신설","問題のあるバス停を置き換え、必要に応じて新設","Substituir ou construir pontos que faltam"],
    autoRelocateHelp: ["原站消失或连接持续中断时，优先复用 300 米内可达的站台。没有合适的就自动选址建站。每轮最多试 3 个位置，失败保留原线。","原站消失或連接持續中斷時，優先使用 300 公尺內可步行且能通車的既有站點，沒有合適站點時才新設。每次修復最多試三個位置，失敗時保留原路線。","If the original stop disappears or its connection remains broken, first try a reachable existing stop within 300 m. Build a new stop only if none is suitable. Try up to three locations per repair. Keep the old line on failure.","Ist die ursprüngliche Haltestelle verschwunden oder die Verbindung dauerhaft unterbrochen, wird bevorzugt eine erreichbare Haltestelle im Umkreis von 300 m wiederverwendet. Andernfalls wird eine neue gebaut. Pro Reparatur werden bis zu drei mögliche Standorte geprüft. Bei einem Fehlschlag bleibt die bisherige Linie erhalten.","При исчезновении прежней остановки или длительном нарушении её связи с дорогой используется доступная остановка в пределах 300 м; иначе строится новая. За один цикл проверяется до трёх мест. При неудаче прежняя линия сохраняется.","기존 정류장이 사라지거나 연결이 지속적으로 끊기면 300m 이내에 접근 가능한 정류장을 우선 재사용합니다. 적합한 곳이 없으면 자동으로 위치를 선정해 신설합니다. 한 번의 복구에서 최대 세 곳을 시험하며 실패하면 기존 노선을 유지합니다.","元のバス停がなくなった場合や接続が継続して途切れている場合は、300 m以内のアクセス可能なバス停を優先して再利用します。適切なバス停がなければ候補地を自動で選んで新設します。1回の復旧で最大3か所を試し、失敗した場合は元の路線を維持します。","Se o ponto original desaparecer ou sua ligação permanecer interrompida, reutiliza de preferência um ponto acessível em até 300 m. Se não houver um adequado, constrói um novo. Tenta até três locais por reparo; se falhar, mantém a linha original."],
    autoJudge: ["运营效果评估和回退","營運效果評估和回退","Evaluate and roll back","Testbetrieb bewerten und bei Bedarf zurücknehmen","Оценка пробных линий и возврат прежней сети","시험 운행 평가 및 복원","試験運行の評価と復元","Avaliar testes e reverter"],
    autoJudgeTitle: ["根据试运行结果自动决定去留","根據試營運結果自動決定去留","Automatically decide which routes to keep based on trial results","Anhand der Testergebnisse automatisch entscheiden, welche Linien bleiben","Автоматически выбирать линии по итогам пробной эксплуатации","시험 운행 결과에 따라 유지 여부 자동 결정","試験運行の結果から採用する路線を自動で決定","Decidir automaticamente quais linhas manter após o teste"],
    autoJudgeHelp: ["只适用于授权自动决定的试运行。明显改善时保留新线并删除可移除的旧线。明显恶化且原线路仍能运营时，恢复原线路并删除可移除的新线。结果不明确时由你决定。","只適用於已授權自動決定的試營運。明顯改善時保留新線並刪除可移除的舊線。明顯惡化且原路線仍可營運時，恢復原路線並刪除可移除的新線。結果不明確時由你決定。","Applies only to trials with automatic decisions enabled. A clear improvement keeps the new lines and removes eligible original lines. A clear decline restores viable original lines and removes eligible trial lines. If the result is unclear, you decide.","Gilt nur für den Probebetrieb mit erlaubter automatischer Entscheidung. Bei klarer Verbesserung bleiben die neuen Linien, und entfernbare alte Linien werden gelöscht. Bei klarer Verschlechterung werden noch nutzbare alte Linien wiederhergestellt und entfernbare Testlinien gelöscht. Bei unklarem Ergebnis entscheiden Sie.","Действует только при разрешённом автоматическом решении по пробной эксплуатации. При явном улучшении новые линии сохраняются, а подлежащие удалению прежние линии удаляются. При явном ухудшении работающие прежние линии восстанавливаются, а подлежащие удалению пробные линии удаляются. Если результат неясен, решаете вы.","자동 결정을 허용한 시험 운행에만 적용됩니다. 뚜렷하게 개선되면 새 노선을 유지하고 삭제 대상인 기존 노선을 폐지합니다. 뚜렷하게 악화되면 운행 가능한 기존 노선을 복원하고 삭제 대상인 시험 노선을 폐지합니다. 결과가 불확실하면 직접 결정합니다.","自動判定を許可した試験運行だけが対象です。明確に改善した場合は新しい路線を採用し、元の路線のうち削除対象のものを廃止します。明確に悪化した場合は運行可能な元の路線を復元し、削除対象の試験路線を廃止します。判断できない場合は自分で決めます。","Vale apenas para testes com decisão automática autorizada. Se houver melhora clara, as novas linhas são mantidas e as anteriores que puderem ser removidas serão excluídas. Se houver piora clara, as linhas anteriores viáveis voltam e as linhas de teste que puderem ser removidas serão excluídas. Se o resultado for inconclusivo, você decide."],
    evolutionHeading: ["线路试运行","路線試營運","Line trials","Linienversuche","Пробная эксплуатация линий","노선 시험 운행","路線の試験運行","Testes de linha."],
    evolutionGuide: ["每项可以单独开启。先检查新线，确认可用后才停开涉及的旧线。试运行会创建新线路，编号可能改变。","每項可以單獨開啟。先檢查新線，確認可用後才停開涉及的舊線。試營運會建立新路線，編號可能改變。","Enable each option separately. Only affected lines pause after the proposed routes pass initial checks. New lines may get new numbers.","Jede Option lässt sich einzeln aktivieren. Erst nach erfolgreicher Erstprüfung der neuen Linien wird der Betrieb der betroffenen bisherigen Linien vorübergehend ausgesetzt. Neue Linien können neue Nummern erhalten.","Каждую возможность можно включить отдельно. Затронутые линии приостанавливаются только после первичной проверки предложения. У новых линий могут измениться номера.","옵션마다 따로 켤 수 있습니다. 새 노선이 초기 검사를 통과한 뒤에만 관련 기존 노선의 운행을 일시 중지합니다. 시험 운행 시 새 노선이 생성되어 번호가 바뀔 수 있습니다.","各項目を個別に有効にできます。提案が初期確認を通過した後で、対象路線だけを一時停止します。新しい路線には別の番号が付くことがあります。","Ative cada opção separadamente. Apenas as linhas afetadas são suspensas depois que a proposta passa pela primeira verificação. Novas linhas podem receber números diferentes."],
    manualGuide: ["手动操作请到“线路管理”，选择模组线路，点击“试改线路”。","手動操作請到“路線管理”，選擇模組路線，點選“試改路線”。","For manual trials, choose a managed line in Lines and click Try changes.","Wählen Sie unter „Linien“ eine verwaltete Linie und öffnen Sie „Änderungen testen“.","Для ручного запуска выберите управляемую линию в разделе «Линии» и нажмите «Попробовать изменить линию».","수동으로 변경을 시험하려면 노선 관리에서 모드가 관리하는 노선을 선택한 뒤 ‘노선 변경 시험하기’를 클릭하세요.","手動で試すには「路線」で管理中の路線を選び、「路線の変更を試す」をクリックしてください。","Para testes manuais, abra Linhas, escolha uma linha gerenciada pelo mod e clique em “Testar mudanças”."],
    cancelTrialBuild: ["取消检查，保持原线","取消檢查，保持原線","Cancel and keep original service","Abbrechen und originalen Service behalten","Отменить и сохранить прежние линии","취소하고 기존 노선 유지","中止して元の路線を維持","Cancele e mantenha o serviço original"],
    trialCancelled: ["已取消试运行，原线未改动。","已取消試營運，原線未改動。","Trial cancelled. Original service kept.","Testbetrieb abgebrochen. Die bisherigen Linien bleiben erhalten.","Пробная эксплуатация отменена. Прежние линии сохранены.","시험 운행을 취소했습니다. 기존 노선은 유지됩니다.","試験運行を中止しました。元の路線は維持されます。","Teste cancelado. As linhas anteriores foram mantidas."],
    keepTrial: ["保留试运行线路","保留試營運路線","Keep trial service","Testlinien übernehmen","Оставить тестовые линии","시험 노선 유지","試験路線を採用","Manter as linhas em teste"],
    undoTrial: ["恢复原线路","恢復原路線","Restore original service","Bisherige Linien wiederherstellen","Восстановить прежние линии","기존 노선 복원","元の路線に戻す","Restaurar as linhas anteriores"],
    trialJump: ["试改线路","試改路線","Try changes","Änderungen testen","Попробовать изменить линию","노선 변경 시험하기","路線の変更を試す","Testar mudanças"],
    trialIntro: ["先检查方案，再决定是否试运行。手动开始的试运行由你决定保留还是回退。","先檢視方案，再決定是否試營運。手動開始的試營運由你決定保留或復原。","Review the proposal before starting. For a trial you start manually, you decide whether to keep it or restore the original service.","Prüfen Sie den Vorschlag vor dem Start. Bei einem manuell gestarteten Probebetrieb entscheiden Sie, ob die neuen oder die bisherigen Linien bleiben.","Проверьте предложение перед запуском. Если вы запустили пробную эксплуатацию вручную, вы решаете, оставить новые линии или восстановить прежние.","시작하기 전에 제안을 확인하세요. 직접 시작한 시험 운행은 유지할지, 기존 노선을 복원할지 직접 결정합니다.","開始前に提案を確認してください。手動で始めた試験運行は、採用するか元の路線に戻すかを自分で決めます。","Confira a proposta antes de começar. Se você iniciar o teste manualmente, cabe a você decidir se mantém a mudança ou restaura as linhas anteriores."],
    inspect1: ["检查增停或跳站","檢查增停或跳站","Check stops","Zusätzliche oder entfallende Halte prüfen","Проверить, где добавить или пропустить остановки","정차 추가 또는 통과 검토","停車の追加・通過を検討","Avaliar inclusão ou supressão de paradas"],
    inspect2: ["寻找可合并线路","尋找可合併路線","Find a merge","Linien zum Zusammenlegen suchen","Найти линии для объединения","통합 가능한 노선 찾기","統合できる路線を探す","Procurar linhas para unir"],
    inspect3: ["寻找拆分点","尋找拆分點","Find a split","Teilungspunkt suchen","Найти место разделения","분할 지점 찾기","分割できる箇所を探す","Procurar ponto de divisão"],
    inspect4: ["寻找替代站","尋找替代站","Find a replacement","Ersatzhaltestelle suchen","Найти замену остановке","대체 정류장 찾기","代わりの停留所を探す","Procurar ponto substituto"],
    kind1: ["调整停靠站","調整停靠站","Adjust stops","Halte anpassen","Изменить остановки","정차 조정","停車を調整","Ajustar as paradas"],
    kind2: ["合并线路","合併路線","Merge","Verschmelzung","Объединить линии","노선 합치기","路線を統合","Mesclar"],
    kind3: ["拆分线路","拆分路線","Split","Linie aufteilen","Разделить линию","노선 분리","分割","Dividir linha"],
    kind4: ["替换损坏站点","替換損壞站點","Replace stop","Haltestelle ersetzen","Заменить остановку","정류장 교체","停留所を置き換える","Substituir o ponto"],
    addReason: ["第 {at} 站后增停一站。记录到 {evidence} 次往返候选站附近与沿线的出行。","第 {at} 站後增停一站。記錄到 {evidence} 次往返候選站附近與沿線的出行。","Add a stop after call {at}. Observed {evidence} trips between this area and the route.","Nach Halt {at} einen weiteren Halt einfügen. {evidence} erfasste Fahrten zwischen dem Umfeld der vorgeschlagenen Haltestelle und der Linie.","Добавить в линию ещё одну остановку после остановки № {at} по порядку. Зафиксировано поездок между окрестностями остановки-кандидата и линией: {evidence}.","{at}번째 정차 뒤에 정차를 추가합니다. 후보 정류장 주변과 노선 사이의 통행이 {evidence}건 기록되었습니다.","{at} 番目の停車の後に停留所を追加します。この地域と路線周辺を行き来する移動が {evidence} 件記録されています。","Adicionar um ponto após a parada {at}. Foram registradas {evidence} viagens entre esta região e a linha."],
    skipReason: ["建议跳过第 {at} 站。附近没有记录到归属该站的出行，且有相邻站可用。","建議跳過第 {at} 站。附近沒有記錄到歸屬該站的出行，且有相鄰站可用。","Skip call {at}. No observed trip endpoints were assigned to it and a nearby stop remains.","Halt {at} auslassen. Dort lagen keine erfassten Start- oder Zielpunkte. Eine nahe Haltestelle bleibt.","Пропустить остановку {at}. К ней не привязаны наблюдаемые отправления или назначения, а поблизости есть другая остановка.","{at}번째 정차를 건너뛰는 방안입니다. 해당 정류장에 할당된 기록된 통행 출발지나 목적지가 없으며 가까운 정류장을 이용할 수 있습니다.","{at} 番目の停車を省きます。割り当てられた出発地や目的地がなく、近くの停留所は残ります。","Pular a parada {at}. Nenhuma origem ou destino observado foi associado a ela, e há outra parada próxima."],
    mergeReason: ["有 {evidence} 个共同站，保留两条线的全部不同站点。","有 {evidence} 個共同站，保留兩條線的全部不同站點。","{evidence} shared stops. Keep all distinct stops from both lines.","{evidence} gemeinsame Haltestellen. Alle unterschiedlichen Haltestellen beider Linien bleiben erhalten.","Общих остановок: {evidence}. Все разные остановки обеих линий сохранятся.","공통 정류장 {evidence}곳이 있습니다. 두 노선의 서로 다른 정류장을 모두 유지합니다.","共通の停留所が {evidence} か所あります。両路線の停留所をすべて残し、重複はまとめます。","{evidence} pontos em comum. Mantém todos os pontos distintos das duas linhas."],
    splitReason: ["原有 {evidence} 站，两条新线在原第 {at} 站换乘。部分乘客需要换车。","原有 {evidence} 站，兩條新線在原第 {at} 站換乘。部分乘客需要換車。","Share call {at} of the original {evidence} stops. Some riders will need to transfer.","Halt {at} von ursprünglich {evidence} bleibt gemeinsamer Umstieg. Für manche Fahrgäste wird ein Umstieg nötig.","Остановка {at} из прежних {evidence} становится общей для пересадки. Некоторым пассажирам потребуется пересадка.","기존 노선의 정차 횟수는 {evidence}회이며 두 새 노선은 기존 {at}번째 정차 지점에서 연결됩니다. 일부 승객은 환승해야 합니다.","元の {evidence} か所の停留所のうち、{at} 番目を共通の乗換停留所にします。一部の乗客に乗り継ぎが必要になります。","A parada {at} das {evidence} originais passa a ser compartilhada. Alguns passageiros precisarão fazer baldeação."],
    buildStopReason: ["原第 {at} 站附近需要新建 1 座公交站，距原站约 {evidence} 米。","原第 {at} 站附近需要新建 1 座公車站，距原站約 {evidence} 米。","Build one bus stop about {evidence} m from former call {at}.","Eine Bushaltestelle etwa {evidence} m vom ursprünglichen Halt {at} entfernt bauen.","Построить одну автобусную остановку примерно в {evidence} м от прежней остановки № {at} по маршруту.","기존 {at}번째 정차 지점에서 약 {evidence}m 떨어진 곳에 새 버스 정류장을 1곳 설치합니다.","元の路線の{at}番目のバス停から約{evidence} m離れた位置にバス停を1か所新設します。","Instalar um ponto de ônibus a cerca de {evidence} m da antiga parada {at}."],
    siteLegend: ["橙圈为原站，绿色为候选站，蓝色为所在道路","橙圈為原站，綠色為候選站，藍色為所在道路","Orange ring · original   Green · candidate   Blue · street","Orange Ring · original Grün · Kandidat Blau · Straße","Оранжевое кольцо — исходная остановка · Зелёный — кандидат · Синий — дорога","주황색 원: 기존 위치 · 초록색: 후보 위치 · 파란색: 도로","オレンジの輪：元の停留所／緑：候補地／青：道路","Círculo laranja: ponto original · Verde: ponto candidato · Azul: via"],
    siteLocate: ["在城市中查看","在城市中檢視","View in city","In der Stadt zeigen","Показать в городе","도시에서 보기","街で確認","Ver na cidade"],
    siteChoice: ["站址 {siteNumber} / {siteCount}","站址 {siteNumber} / {siteCount}","Site {siteNumber} of {siteCount}","Standort {siteNumber} von {siteCount}","Место остановки {siteNumber} из {siteCount}","후보 위치 {siteNumber}/{siteCount}","候補地 {siteNumber}/{siteCount}","Local do ponto {siteNumber} de {siteCount}"],
    nextRepairSite: ["下一个站址","下一個站址","Next site","Nächster Standort","Следующее место остановки","다음 후보 위치","次の候補地","Próximo local"],
    prevRepairSite: ["上一个站址","上一個站址","Previous site","Vorheriger Standort","Предыдущее место остановки","이전 후보 위치","前の候補地","Local anterior"],
    siteExplain: ["已检查人行通道和前后站的行车方向。确认后才建站，优先沿用前一站的样式。取消或回退时，仅清理本次新建、没有移位且无人使用的站。","已檢查人行通道和前後站的行車方向。確認後才建站，優先沿用前一站的樣式。取消或回退時，僅清理本次新建、沒有移位且無人使用的站。","Pedestrian and driving access checked. Build only on confirmation. Prefer the previous stop’s style. On cancellation or rollback, remove only this trial’s unused, unmoved stop.","Zufahrt für Busse und Fußwege wurden geprüft. Gebaut wird erst nach Bestätigung, möglichst im Stil der vorherigen Haltestelle. Bei Abbruch oder Rücknahme wird nur die in diesem Test neu gebaute, ungenutzte und nicht verschobene Haltestelle entfernt.","Проверены пеший доступ и направление движения к соседним остановкам. Новая остановка строится только после подтверждения, по возможности в стиле предыдущей остановки. При отмене или откате удаляется только остановка, построенная в рамках этой пробной эксплуатации, если она не используется и не перемещена.","보행 접근과 앞뒤 정류장 사이의 운행 방향을 확인했습니다. 확정 후에만 설치하며 직전 정류장의 형태를 우선 사용합니다. 취소하거나 되돌릴 때는 이번에 새로 설치한 정류장 중 위치가 바뀌지 않고 이용되지 않는 것만 삭제합니다.","徒歩でのアクセスと、前後の停留所とのバスの走行方向を確認済みです。確定後に設置し、前のバス停と同じ外観を優先します。取り消しまたは元に戻した場合は、この試験で新設した未使用かつ移動されていないバス停だけを削除します。","O acesso a pé e os trajetos dos ônibus antes e depois do ponto foram verificados. O ponto só será construído após confirmação, de preferência no modelo do ponto anterior. Ao cancelar ou reverter, só será removido o ponto criado neste teste, desde que não esteja em uso nem tenha sido movido."],
    buildAndTry: ["新建 1 座车站并试运行","新建 1 座車站並試營運","Build 1 stop and start trial","1 Haltestelle bauen und Testbetrieb starten","Построить 1 остановку и начать испытание","정류장 1곳을 만들고 시험 운행 시작","停留所を 1 か所設置して試験運行を開始","Construir 1 ponto de ônibus e iniciar o teste"],
    buildingStop: ["等待游戏建成新站，原线路暂时保持不变。","等待遊戲建成新站，原路線暫時保持不變。","Waiting for the game to build the bus stop. The original line stays in place.","Das Spiel baut die Haltestelle. Die ursprüngliche Linie bleibt bestehen.","Игра создаёт автобусную остановку. Исходная линия сохраняется.","게임에서 새 버스 정류장을 설치할 때까지 기다립니다. 기존 노선은 유지됩니다.","ゲームが新しいバス停を設置するまでお待ちください。元の路線はそのままです。","Aguardando o jogo instalar o ponto de ônibus. A linha original é mantida."],
    checkingNewStop: ["新公交站已建成，正在检查公交行车路径和乘客步行接入。","新公車站已建成，正在檢查公車行駛路徑與乘客步行可達性。","The bus stop is built. Checking bus routes and walking access.","Die Bushaltestelle wurde gebaut. Fahrwege und Fußwege werden geprüft.","Автобусная остановка построена. Проверяем проезд автобусов и пеший доступ.","버스 정류장을 설치했습니다. 버스가 다닐 수 있는 경로와 도보 접근을 확인합니다.","バス停を設置しました。バスの走行経路と徒歩でのアクセスを確認しています。","O ponto de ônibus foi instalado. Verificando os trajetos dos ônibus e o acesso a pé."],
    repairBuilt: ["新站已接入，线路开始试运行。","新站已接入，路線開始試營運。","New stop connected. Trial started.","Neue Haltestelle angebunden. Testbetrieb gestartet.","Новая остановка подключена. Началась пробная эксплуатация.","새 정류장을 연결하고 시험 운행을 시작했습니다.","新しい停留所を接続し、試験運行を開始しました。","Novo ponto conectado. A operação em teste começou."],
    nextRepairAttempt: ["该位置未通过检查，正在尝试其他位置。","該位置未透過檢查，正在嘗試其他位置。","Site failed checks. Trying another location.","Der Standort hat die Prüfung nicht bestanden. Ein anderer Standort wird versucht.","Место остановки не прошло проверку. Проверяется другое место.","이 위치가 검사에 통과하지 못해 다른 위치를 시험 중입니다.","候補地が確認を通過しませんでした。別の場所を試しています。","O local não passou nas verificações. Tentando outro local."],
    noRepairStyle: ["没有可建造的路边公交站样式，已保留原线。","沒有可建造的路邊公車站樣式，已保留原線。","No compatible stop model. Original line kept.","Kein passendes Haltestellenmodell vorhanden. Die bisherige Linie bleibt bestehen.","Не найден подходящий вариант остановки. Прежняя линия сохранена.","사용할 수 있는 정류장 모델이 없습니다. 기존 노선은 유지됩니다.","対応する停留所のモデルがありません。元の路線は維持されます。","Nenhum modelo de ponto compatível foi encontrado. A linha anterior foi mantida."],
    failedRepairSite: ["游戏未能确认站台或通行路径。原线保留，可换个站址再试。","遊戲未能確認站臺或通行路徑。原線保留，可換個站址再試。","The stop or its route could not be confirmed. Original line kept. Try another site.","Die Haltestelle oder der Fahrweg konnte nicht bestätigt werden. Die bisherige Linie bleibt. Versuchen Sie einen anderen Standort.","Не удалось подтвердить остановку или путь к ней. Прежняя линия сохранена. Попробуйте другое место.","정류장 또는 운행 경로를 확인하지 못했습니다. 기존 노선은 유지됩니다. 다른 위치를 사용해 보세요.","停留所または経路を確認できませんでした。元の路線は維持されます。別の候補地を試してください。","Não foi possível confirmar o ponto ou o trajeto. A linha anterior foi mantida. Tente outro local."],
    relocateReason: ["原第 {at} 站改用约 {evidence} 米外的已有站台。","將第 {at} 個停靠站換成約 {evidence} 公尺外的站點。","Replace call {at} with a platform about {evidence} m away.","Halt {at} durch eine bestehende Haltestelle in etwa {evidence} m Entfernung ersetzen.","Заменить остановку № {at} по маршруту существующей остановкой примерно в {evidence} м от неё.","기존 {at}번째 정차 지점 대신 약 {evidence}m 떨어진 기존 정류장을 이용합니다.","{at} 番目の停留所を約 {evidence} m 離れた停留所に変更します。","Substituir a parada {at} por um ponto a cerca de {evidence} m."],
    changePreview: ["涉及 {lines}  ·  新方案 {sizes} 站","涉及 {lines}  ·  新方案 {sizes} 站","Lines {lines}  ·  New stop counts {sizes}","Linien {lines} · Neue Haltestellenanzahl {sizes}","Затронутые линии {lines} · Число остановок в новых вариантах {sizes}","노선 {lines} · 새 정차 횟수 {sizes}","路線 {lines} · 変更後の停車回数 {sizes}","Linhas {lines} · Novas quantidades de paradas {sizes}"],
    launchChange: ["开始试运行","開始試營運","Start trial","Testbetrieb starten","Начать пробную эксплуатацию","시험 운행 시작","試験運行を開始","Iniciar operação em teste"],
    declineChange: ["放弃建议","放棄建議","Dismiss suggestion","Vorschlag verwerfen","Отклонить предложение","제안 닫기","提案を破棄","Desconsiderar sugestão."],
    draftBlock: ["请先处理当前规划预览，再检查线路。","請先處理目前的規劃預覽，再檢查路線。","Finish the current planning preview first.","Beenden Sie zuerst die aktuelle Planungsvorschau.","Сначала закончите текущий предварительный просмотр планирования.","현재 계획 미리보기를 먼저 완료하십시오.","先に現在の計画プレビューを処理してください。","Termine o planejamento atual primeiro."],
    notEligible: ["本线受保护、分时运营、手动配车或当前路径异常。请先检查线路状态。","本線受保護、分時營運、手動配車或當前路徑異常。請先檢查路線狀態。","This line may be protected, run only at certain times, have a manual fleet override or have a route fault. Check its status.","Prüfen Sie Linienschutz, Betriebszeiten, manuelle Fahrzeugvorgaben und den Zustand des Fahrwegs.","Линия может быть защищена, работать только в определённые часы, иметь ручную настройку числа автобусов или неисправный маршрут. Проверьте состояние линии.","이 노선은 보호 상태이거나 특정 시간대에만 운행되거나 수동 배차가 적용되었거나 운행 경로에 문제가 있을 수 있습니다. 노선 상태를 확인하세요.","路線の保護、時間帯別運行、手動配車の設定、経路の異常を確認してください。","Confira a proteção da linha, os horários de operação, a frota definida manualmente e possíveis problemas no trajeto."],
    noChange1: ["没有发现有足够出行支持的增停或跳站方案。","沒有發現有足夠出行支援的增停或跳站方案。","Insufficient evidence to change stops.","Zu wenige erfasste Fahrten, um die Haltestellen zu ändern.","Недостаточно данных о поездках для изменения остановок.","정류장을 바꿀 만큼 통행 기록이 충분하지 않습니다.","停車位置を変更するための移動データが不足しています。","Há poucos dados de viagens para alterar as paradas."],
    noChange2: ["没有可合并的线路。合并需要同向重叠、站序兼容、票价相同，并有共同可用的车型。", "沒有可合併的路線。合併需要同向重疊、站序相容、票價相同，並有共同可用的車型。", "No lines can be merged. Merging requires same-direction overlap, compatible stop order, matching fares, and a shared bus model.", "Keine Linien können zusammengeführt werden. Erforderlich sind Überlappung in gleicher Richtung, passende Haltefolge, gleicher Tarif und ein gemeinsames Busmodell.", "Нет маршрутов для объединения. Нужны совпадающее направление, совместимый порядок остановок, одинаковый тариф и общая модель автобуса.", "합칠 수 있는 노선이 없습니다. 같은 방향의 중복 구간, 호환되는 정차 순서, 같은 운임과 공통 차종이 필요합니다.", "統合可能な路線がありません。同方向の重複、両立する停車順、同じ運賃、共通の車種が必要です。", "Nenhuma linha pode ser unida. É preciso haver trechos no mesmo sentido, ordem de paradas compatível, tarifas iguais e um modelo de ônibus em comum."],
    noChange3: ["至少需要 12 站、6 公里，并有合适的共同换乘站。","至少需要 12 站、6 公里，並有合適的共同換乘站。","Requires at least 12 stops, 6 km and a shared interchange.","Mindestens 12 Haltestellen, 6 km und eine gemeinsame Umsteigehaltestelle erforderlich.","Нужно не менее 12 остановок, 6 км и общая пересадочная остановка.","정류장 12개 이상, 길이 6km 이상, 공통 환승 정류장이 필요합니다.","停留所が 12 か所以上、距離が 6 km 以上で、共通の乗換停留所が必要です。","São necessários pelo menos 12 pontos de parada, 6 km e um ponto de baldeação em comum."],
    noChange4: ["未找到能单独修复的故障站，或 300 米内没有同时满足步行和行车条件的站址。","未找到能單獨修復的故障站，或 300 米內沒有同時滿足步行和行車條件的站址。","No eligible fault or walkable, drivable site within 300 m.","Keine separat reparierbare Störung oder im Umkreis von 300 m kein Standort mit Fußweg- und Busanbindung gefunden.","Нет неисправной остановки, которую можно исправить отдельно, или в пределах 300 м нет подходящего места с пешим доступом и возможностью проезда автобуса.","개별 복구가 가능한 고장 정류장이 없거나 300m 이내에서 보행과 버스 운행 조건을 모두 충족하는 위치를 찾지 못했습니다.","復旧対象の問題がないか、300 m 以内に徒歩とバスの両方でアクセスできる候補地がありません。","Nenhum problema elegível ou local acessível a pé e de ônibus em até 300 m."],
    outdated: ["线路或客流有变化，请重新检查。","路線或客流有變化，請重新檢查。","The line or trips changed. Check again.","Die Linie oder die erfassten Fahrten haben sich geändert. Prüfen Sie erneut.","Линия или данные о поездках изменились. Проверьте ещё раз.","노선이나 통행 기록이 바뀌었습니다. 다시 확인하세요.","路線または移動の記録が変わりました。もう一度確認してください。","A linha ou as viagens mudaram. Verifique novamente."],
    checkingNew: ["正在检查新线路的道路和乘客连接，原线仍在运营。","正在檢查新路線的道路和乘客連線，原線仍在營運。","Checking new paths and passenger access. The old service is still running.","Neue Fahrwege und Fußweganschlüsse werden geprüft. Die bisherigen Linien sind weiterhin in Betrieb.","Проверяем новые пути движения и доступ к остановкам. Прежние линии пока работают.","새 노선의 운행 경로와 승객 접근 경로를 확인 중입니다. 기존 노선은 계속 운행 중입니다.","新路線の走行経路と乗客のアクセスを確認中です。元の路線は引き続き運行しています。","Verificando os novos trajetos e o acesso dos passageiros. A linha anterior continua em operação."],
    newFailed: ["新方案未通过检查，原线保持不变。","新方案未通過檢查，原線保持不變。","Proposal failed checks. Original service kept.","Der Vorschlag hat die Prüfung nicht bestanden. Die bisherigen Linien bleiben unverändert.","Предложение не прошло проверку. Прежние линии остаются без изменений.","제안 노선이 검사에 통과하지 못했습니다. 기존 노선 운행은 유지됩니다.","提案が確認を通過しませんでした。元の路線はそのまま維持されます。","A proposta não passou nas verificações. As linhas anteriores foram mantidas sem alterações."],
    trialStarted: ["新线已开始试运行，旧线暂时停运。","新線已開始試營運，舊線暫時停運。","Trial running. Original lines paused.","Testbetrieb läuft. Der Betrieb der bisherigen Linien ist vorübergehend ausgesetzt.","Началась пробная эксплуатация. Прежние линии приостановлены.","시험 운행 중입니다. 기존 노선은 일시 정지했습니다.","試験運行を開始しました。元の路線は休止中です。","A operação em teste começou. As linhas anteriores foram suspensas."],
    beforeTrial: ["调整前","調整前","Before","Vor der Änderung","До изменения","변경 전","変更前","Antes da alteração"],
    afterTrial: ["试运行","試營運","Trial","Testbetrieb","Пробная эксплуатация","시험 운행","試験運行","Em teste"],
    sampleCount: ["{n} 次记录","{n} 次記錄","{n} checks","Messungen · {n}","Замеров · {n}","기록 {n}회","記録 {n}回","Medições · {n}"],
    trialMetric: ["候车 {waiting} 人  ·  车上 {aboard} 人  ·  车辆 {vehicles} 辆  ·  等待 {wait} 分钟","候車 {waiting} 人  ·  車上 {aboard} 人  ·  車輛 {vehicles} 輛  ·  等待 {wait} 分鐘","Waiting {waiting}  ·  On board {aboard}  ·  Buses {vehicles}  ·  Wait {wait} min","Wartende {waiting} · Im Bus {aboard} · Busse {vehicles} · Wartezeit {wait} Min.","Ожидают {waiting} · В автобусах {aboard} · Автобусов {vehicles} · Ожидание {wait} мин","대기 {waiting}명 · 탑승 {aboard}명 · 버스 {vehicles}대 · 대기 {wait}분","待ち客 {waiting} 人 · 乗車中 {aboard} 人 · バス {vehicles} 台 · 待ち時間 {wait} 分","Esperando {waiting} · A bordo {aboard} · Ônibus {vehicles} · Espera {wait} min"],
    trialRead: ["先预热 2 次，再观察 12 次。人数和车辆为每次检查的平均值，等待时长按候车人数加权。","先預熱 2 次，再觀察 12 次。人數和車輛為每次檢查的平均值，等待時長按候車人數加權。","Two warm-up checks then 12 observations. Counts are averages per check. Wait is weighted by waiting passengers.","Nach 2 Vorprüfungen folgen 12 Messungen. Personen- und Buszahlen sind Mittelwerte je Messung. Die Wartezeit wird nach der Zahl der Wartenden gewichtet.","После двух предварительных проверок выполняется 12 замеров. Для людей и автобусов показаны средние значения за замер. Время ожидания взвешено по числу ожидающих.","준비 점검 2회 후 12회 관측합니다. 인원과 차량 수는 관측당 평균이며 대기 시간은 대기 인원에 따라 가중 평균합니다.","準備確認を2回行ってから12回観測します。人数と車両数は観測ごとの平均です。待ち時間は待ち客数で重み付けします。","Após 2 verificações iniciais, são feitas 12 medições. As quantidades de pessoas e ônibus são médias por medição. O tempo de espera é ponderado pelo número de pessoas na fila."],
    reviewNow: ["立即评估","立即評估","Evaluate now","Jetzt bewerten","Оценить сейчас","즉시 평가","今すぐ評価する","Avaliar agora"],
    holdNow: ["改由我决定","改由我決定","Take control","Selbst entscheiden","Решить самостоятельно","직접 결정하기","自分で決める","Decidir manualmente"],
    delegateNow: ["允许自动决定","允許自動決定","Delegate decision","Mod entscheiden lassen","Передать решение моду","자동 결정 허용","自動判定に任せる","Deixar o mod decidir"],
    holdResult: ["已切换为手动决定。","已切換為手動決定。","Manual review selected.","Die Entscheidung liegt jetzt bei Ihnen.","Теперь решение за вами.","직접 결정하도록 변경했습니다.","手動で決める設定に切り替えました。","Agora você decide."],
    trialProtected: ["试运行线路有变，已停止自动决定。请手动检查。","試營運路線已變更，自動決定已停止。請手動檢查。","The trial lines changed. Automatic decisions are paused. Review the changes yourself.","Die Linien im Probebetrieb haben sich geändert. Automatische Entscheidungen sind ausgesetzt. Prüfen Sie die Änderungen selbst.","Линии пробной эксплуатации изменились. Автоматическое решение приостановлено. Проверьте изменения вручную.","시험 운행 노선이 변경되어 자동 결정이 중지됐습니다. 변경 사항을 직접 확인하세요.","試験路線が変更されたため、自動判定を一時停止しました。変更内容を手動で確認してください。","As linhas em teste mudaram. As decisões automáticas foram suspensas. Verifique as mudanças manualmente."],
    collecting: ["正在收集试运行数据。","正在收集試營運資料。","Collecting observations.","Daten zum Testbetrieb werden erfasst.","Собираются данные о пробной эксплуатации.","시험 운행 데이터를 수집하고 있습니다.","試験運行のデータを収集中です。","Coletando dados do teste."],
    checkingFault: ["新线连接异常，正在复查。","新線連線異常，正在複查。","Rechecking new route connections.","Verbindungsproblem bei einer neuen Linie. Erneute Prüfung läuft.","На новой линии нарушено соединение. Идёт повторная проверка.","새 노선에 연결 문제가 있어 다시 확인하고 있습니다.","新路線に接続の問題があり、再確認しています。","Problema de conexão na nova linha. Verificando novamente."],
    suggestKeep: ["建议保留新线","建議保留新線","Recommend keeping new service","Empfehlung · Neue Linien beibehalten","Рекомендуется оставить новые линии","새 노선 유지 권장","新路線の採用を推奨","Recomendação · Manter as novas linhas"],
    suggestUndo: ["建议恢复旧线","建議恢復舊線","Recommend restoring old service","Empfehlung · Bisherige Linien wiederherstellen","Рекомендуется восстановить прежние линии","기존 노선 복원 권장","元の路線への復元を推奨","Recomendação · Restaurar as linhas anteriores"],
    uncertain: ["变化不明显或原有数据不足，请手动决定。","變化不明顯或原有資料不足，請手動決定。","Inconclusive or incomplete baseline. Decide manually.","Keine eindeutige Änderung oder zu wenige Vergleichsdaten. Entscheiden Sie selbst.","Изменения незначительны или исходных данных недостаточно. Примите решение вручную.","변화가 뚜렷하지 않거나 기존 데이터가 부족합니다. 직접 결정하세요.","変化が小さいか、比較用のデータが不足しています。手動で決めてください。","A mudança foi pequena ou faltam dados anteriores. Decida manualmente."],
    unsafeUndo: ["旧线可能仍有损坏，已停止自动回退。","舊線可能仍有損壞，已停止自動回退。","Original service may be damaged. Automatic rollback stopped.","Der bisherige Fahrweg ist möglicherweise unterbrochen. Die automatische Wiederherstellung wurde abgebrochen.","Прежний маршрут может быть нарушен. Автоматическое восстановление остановлено.","기존 노선이 끊겼을 수 있어 자동 복원을 중단했습니다.","元の路線が運行できない可能性があるため、自動復元を中止しました。","O trajeto anterior pode estar interrompido. A restauração automática foi interrompida."],
    keptTrial: ["已保留新线","已保留新線","New service retained","Neue Linien übernommen","Новые линии сохранены","새 노선 유지 완료","新路線を採用しました","Novas linhas mantidas"],
    undoneTrial: ["已恢复旧线","已恢復舊線","Original service restored","Bisherige Linien wiederhergestellt","Прежние линии восстановлены","기존 노선 복원 완료","元の路線に戻しました","Linhas anteriores restauradas"],
    trialAuto: ["自动决定 · 关闭面板后才会执行","自動決定 · 關閉面板後才會執行","Automatic decision after the panel closes","Automatische Entscheidung erst nach Schließen des Fensters","Автоматическое решение после закрытия окна","창을 닫은 후 자동 결정","パネルを閉じた後に自動で決定","Decisão automática após fechar o painel"],
    trialHuman: ["等待玩家决定","等待玩家決定","Waiting for your decision","Wartet auf Ihre Entscheidung","Ожидается ваше решение","플레이어 결정 대기 중","プレイヤーの判断待ち","Aguardando sua decisão"],
    trialLines: ["原线 {a}  →  试运行 {b}","原線 {a}  →  試營運 {b}","Original {a}  →  Trial {b}","Vorher {a} → Test {b}","Прежние линии {a} → Пробные линии {b}","기존 {a} → 시험 {b}","元の路線 {a} → 試験路線 {b}","Original {a} → Em teste {b}"],
    servicePending: ["修改已提交，等待游戏确认。暂停时请恢复模拟。","修改已提交，等待遊戲確認。暫停時請恢復模擬。","Waiting for game confirmation. Resume the simulation if paused.","Änderung übermittelt. Warten auf Bestätigung durch das Spiel. Setzen Sie die Simulation fort, falls sie pausiert ist.","Изменение отправлено. Дождитесь подтверждения игры. Если симуляция на паузе, возобновите её.","변경을 요청하고 게임의 확인을 기다리고 있습니다. 일시 중지 상태라면 시뮬레이션을 재개하세요.","変更を送信し、ゲームの確認を待っています。一時停止中はシミュレーションを再開してください。","Alteração enviada. Aguardando confirmação do jogo. Retome a simulação se estiver pausada."],
    serviceUnconfirmed: ["上次修改未能确认，请核对当前设置。","上次修改未能確認，請核對當前設定。","Last change unconfirmed. Check the current settings.","Letzte Änderung nicht bestätigt. Prüfen Sie die aktuellen Einstellungen.","Последнее изменение не подтверждено. Проверьте текущие настройки.","최근 변경이 확인되지 않았습니다. 현재 설정을 확인하세요.","前回の変更を確認できませんでした。現在の設定を確認してください。","A última alteração não foi confirmada. Confira as configurações atuais."],
    fareApplied: ["上次票价修改已生效","上次票價修改已生效","Last fare change confirmed","Letzte Fahrpreisänderung wirksam","Последнее изменение тарифа вступило в силу","최근 운임 변경이 적용되었습니다","前回の運賃変更が反映されました","Última alteração de tarifa aplicada"],
    fleetApplied: ["上次配车目标已生效，实际车辆由车库派出","上次配車目標已生效，實際車輛由車庫派出","Last fleet target confirmed. Depots supply the buses","Letztes Flottenziel bestätigt. Depots liefern die Busse","Целевое число автобусов подтверждено. Фактический выпуск зависит от депо.","최근에 지정한 차량 수가 반영되었습니다. 실제 차량은 차고지에서 배차합니다.","前回の目標台数の変更が反映されました。実際の車両はバス車庫から配車されます。","Última meta de frota confirmada. As garagens fornecem os ônibus."],
    fleetReleased: ["已解除手动配车","已解除手動配車","Manual target cleared","Manuelle Zuteilung aufgehoben","Ручное назначение автобусов отменено","수동 배차 해제 완료","手動配車を解除しました","Ajuste manual da frota removido"],
    additionCreated: ["已自动加线，开始观察客流","已自動加線，開始觀察客流","Line added. Monitoring ridership","Linie hinzugefügt. Fahrgastaufkommen wird beobachtet.","Линия добавлена. Собираются данные о пассажиропотоке.","노선을 자동으로 추가했습니다. 이용객 수를 관측하기 시작합니다.","路線を追加しました。利用状況を確認中です。","Linha adicionada automaticamente. Monitorando o fluxo de passageiros."],
    additionUsed: ["已在新增线路上观察到乘客","已在新增路線上觀察到乘客","Passengers observed on the new line","Auf der neuen Linie wurden Fahrgäste erfasst","На новой линии появились пассажиры","새 노선에서 승객이 확인되었습니다","新路線で乗客を確認しました","Passageiros registrados na nova linha"],
    additionEmpty: ["新线 12 次检查均未见乘客，请检查接驳","新線 12 次檢查均未見乘客，請檢查接駁","No riders observed in 12 checks. Review connections","Bei 12 Prüfungen keine Fahrgäste. Anschlüsse prüfen.","За 12 проверок пассажиров не было. Проверьте пересадки и доступ к остановкам.","12번 확인하는 동안 승객이 없었습니다. 연결을 확인하세요.","12 回の確認で利用者がいません。停留所への接続を確認してください。","Nenhum passageiro em 12 verificações. Confira as conexões."],
    additionNoBus: ["新线未见乘客，最近一次检查无车，请检查车库","新線未見乘客，最近一次檢查無車，請檢查車庫","No riders observed and no bus at the last check. Review depots","Auf der neuen Linie wurden keine Fahrgäste erfasst; bei der letzten Prüfung war kein Bus vorhanden. Busdepots prüfen.","Пассажиров на новой линии не наблюдалось, а при последней проверке не было автобусов. Проверьте автобусные парки.","새 노선에서 승객이 관측되지 않았으며 마지막 점검 때 버스도 없었습니다. 차고지를 확인하세요.","前回の確認で利用者もバスもいませんでした。車庫を確認してください。","Nenhum passageiro observado e nenhum ônibus na última verificação. Confira as garagens."],
    serviceJump: ["配车与票价","配車與票價","Fleet & fares","Flotte & Tarif","Парк и тариф","배차 및 운임","車両と運賃","Frota e tarifa"],
    manualLine: ["游戏管理","遊戲管理","Game managed","Vom Spiel verwaltet","Управляет игра","게임에서 관리","ゲームが管理","Gerenciada pelo jogo"],
    modLine: ["模组管理","模組管理","Mod managed","Von der Mod verwaltet","Управляет мод","모드에서 관리","MODが管理","Gerenciada pelo mod"],
    serviceBlocked: ["线路受保护。解除保护或确认线路改动后才能编辑。","路線受保護。解除保護或確認路線改動後才能編輯。","Unlock this line or accept its edits to change service.","Heben Sie den Schutz auf oder übernehmen Sie die Änderungen an der Linie, um den Betrieb zu bearbeiten.","Снимите защиту или примите внесённые изменения, чтобы настроить работу линии.","이 노선의 운행을 편집하려면 보호를 해제하거나 노선 변경을 승인하세요.","運行設定を変更するには、路線の保護を解除するか、編集内容を承認してください。","Remova a proteção ou aceite as alterações da linha para editar sua operação."],
    manualHelp: ["你可以改这条线的配车和票价。模组不会自动调车或修复它。","你可以改這條線的配車和票價。模組不會自動調車或修復它。","You can edit buses and fares. Automatic dispatch and repairs are off for this line.","Sie können Fahrzeugzahl und Fahrpreis ändern. Automatische Fahrzeugzuteilung und Reparaturen sind für diese Linie ausgeschaltet.","Можно изменить число автобусов и тариф. Автоматическое распределение автобусов и ремонт этой линии отключены.","이 노선의 차량 수와 운임은 직접 바꿀 수 있습니다. 자동 배차와 자동 복구는 꺼져 있습니다.","車両数と運賃は手動で変更できます。この路線の自動配車と自動修復は無効です。","Você pode alterar a quantidade de ônibus e a tarifa. O ajuste automático de frota e os reparos estão desativados nesta linha."],
    fleetReadout: ["游戏目标 {count} 辆 · 实到 {actual} 辆","遊戲目標 {count} 輛  ·  實到 {actual} 輛","Target {count} buses · {actual} in service","Spielvorgabe {count} · Im Einsatz {actual}","Цель в игре {count} · На линии {actual}","게임 목표 {count}대 · 운행 {actual}대","ゲームの目標 {count}台・運行中 {actual}台","Meta do jogo {count} · Em circulação {actual}"],
    ticketReadout: ["每次乘车 {charged}","每次乘車 {charged}","Fare per ride {charged}","Fahrpreis pro Fahrt {charged}","Стоимость поездки {charged}","1회 승차 운임 {charged}","1回の運賃 {charged}","Tarifa por embarque {charged}"],
    waitingPrice: ["已设为 {fare}，等待游戏更新","已設為 {fare}，等待遊戲更新","Set to {fare}, waiting for the game","{fare} angefordert. Das Spiel hat die Änderung noch nicht bestätigt.","Запрошен тариф {fare}. Ожидаем подтверждения от игры.","운임 {fare} 적용을 요청했습니다. 게임의 확인을 기다리는 중입니다.","運賃 {fare} を申請しました。ゲーム側の反映待ちです。","Tarifa {fare} solicitada. Aguardando confirmação do jogo."],
    ticketEdit: ["单程票价","單程票價","Single fare","Einzelfahrpreis","Тариф за поездку","1회 승차 운임","片道運賃","Tarifa por viagem"],
    savePrice: ["应用票价","應用票價","Apply fare","Tarif übernehmen","Сохранить тариф","운임 적용","運賃を適用","Aplicar tarifa"],
    rideFree: ["免费","免費","Free","Kostenlos","Бесплатно","무료","無料","Grátis"],
    editFree: ["设为免费","設為免費","Make free","Kostenlos anbieten","Сделать проезд бесплатным","무료로 설정","無料にする","Tornar gratuito"],
    priceRange: ["输入 {fareMin}–{fareMax}，或填 0 免费乘车。","輸入 {fareMin}–{fareMax}，或填 0 免費乘車。","Enter {fareMin}–{fareMax} or 0 for free rides.","Einen Wert zwischen {fareMin} und {fareMax} eingeben. 0 bedeutet kostenlose Fahrten.","Введите тариф от {fareMin} до {fareMax} или 0 для бесплатного проезда.","{fareMin}~{fareMax}를 입력하세요. 0이면 무료입니다.","{fareMin}〜{fareMax} を入力してください。無料の場合は 0 です。","Digite um valor de {fareMin} a {fareMax}. Use 0 para viagens gratuitas."],
    unavailablePrice: ["游戏暂未提供票价设置。","遊戲暫未提供票價設定。","Fare controls unavailable.","Das Spiel bietet derzeit keine Fahrpreiseinstellung an.","Игра пока не позволяет изменить тариф.","지금은 게임에서 운임을 설정할 수 없습니다.","現在、ゲームで運賃を設定できません。","O jogo ainda não permite ajustar a tarifa."],
    gameTarget: ["目标车辆数","目標車輛數","Target buses","Zielzahl der Busse","Целевое число автобусов","목표 차량 수","目標台数","Meta de ônibus"],
    applyTarget: ["设置配车目标","設定配車目標","Set target bus count","Zielzahl der Busse festlegen","Задать целевое число автобусов","목표 차량 수 설정","目標台数を設定","Definir a meta de ônibus"],
    undoTarget: ["解除手动配车","解除手動配車","Clear manual fleet target","Manuelle Zuteilung aufheben","Отменить ручное назначение автобусов","수동 배차 해제","手動配車を解除","Remover ajuste manual da frota"],
    targetRange: ["可设 {min}–{max} 辆。按当前行程换算发车间隔，改道后目标可能变化。实际派车还取决于车库和路况。","可指定 {min}–{max} 輛車。發車間隔依目前路線的行程換算。改道後目標可能改變，實際配車還取決於車庫和路況。","Choose {min}–{max} buses. This sets the headway for the current journey. Rerouting may change the target. Dispatch depends on depots and roads.","Wählen Sie {min} bis {max} Busse. Dies ändert den Takt für die aktuelle Strecke. Ein neuer Fahrweg kann den Zielwert ändern. Die Zuteilung hängt von Depots und Straßen ab.","Выберите от {min} до {max} автобусов. Это меняет интервал на текущем маршруте. После пересчёта пути цель может измениться. Выпуск зависит от депо и дорог.","{min}~{max}대 범위에서 선택하세요. 현재 노선의 운행 소요 시간에 따라 배차 간격을 설정합니다. 경로가 변경되면 목표 차량 수가 바뀔 수 있으며 실제 배차는 차고지와 도로 상황에 따라 달라집니다.","バスを {min}〜{max} 台指定できます。現在の経路の運行間隔が変わります。経路を引き直すと目標台数も変わる場合があります。実際の配車は車庫と道路の状況によります。","Escolha de {min} a {max} ônibus. Isso ajusta o intervalo entre partidas com base no trajeto atual. Mudanças no trajeto podem alterar a meta. O despacho depende das garagens e das vias."],
    takesOver: ["手动配车后，本线自动调车暂停，直到你解除手动配车。","手動配車後，本線自動調車暫停，直到你解除手動配車。","A manual target overrides this line’s automatic dispatch until cleared.","Eine feste Fahrzeugvorgabe hat für diese Linie Vorrang vor der automatischen Zuteilung, bis Sie sie aufheben.","Ручной выбор числа автобусов имеет приоритет над автоматическим распределением на этой линии, пока вы его не отмените.","수동 배차 목표를 해제할 때까지 이 노선의 자동 배차보다 수동 설정이 우선합니다.","固定車両数の設定を解除するまで、この路線の自動配車より手動設定が優先されます。","Uma meta de frota manual tem prioridade sobre o ajuste automático desta linha até ser desativada."],
    unavailableCount: ["等待游戏提供完整路径和可用的配车范围。","等待遊戲提供完整路徑和可用的配車範圍。","Waiting for a complete route and vehicle limits.","Warten auf den vollständigen Fahrweg und die zulässige Buszahl.","Ожидание полного пути и допустимого диапазона числа автобусов.","게임에서 전체 경로와 배차 가능한 차량 수 범위를 가져오는 중입니다.","ゲームから経路全体と設定可能な台数の範囲を取得中です。","Aguardando o trajeto completo e os limites da frota informados pelo jogo."],
    planHeading: ["昼夜配车","晝夜配車","Scheduled service","Busse bei Tag und Nacht","Выпуск днём и ночью","주간·야간 배차","昼夜別の配車","Frota diurna e noturna"],
    dayCount: ["白天车辆数","白天車輛數","Day buses","Busse tagsüber","Автобусов днём","주간 차량 수","昼間の台数","Ônibus de dia"],
    nightCount: ["夜间车辆数","夜間車輛數","Night buses","Busse nachts","Автобусов ночью","야간 차량 수","夜間の台数","Ônibus à noite"],
    savePlan: ["按此数量发车","按此數量發車","Keep these targets","Diese Buszahlen übernehmen","Применить указанное число автобусов","지정한 대수로 배차","指定台数で運行","Usar estas quantidades"],
    saveAdaptive: ["按客流增减","按客流增減","Adapt to demand","Nach Nachfrage anpassen","Регулировать по спросу","이용객 수에 따라 조정","利用状況に応じて増減","Ajustar conforme o fluxo de passageiros"],
    planRange: ["每个时段填 1–{maxPlan} 辆。填相同数字可全天使用同一目标。仅在运营时段生效。","每個時段填 1–{maxPlan} 輛。兩個時段填相同數字即可使用相同目標。僅於營運時段生效。","Enter 1–{maxPlan} buses per period. Use the same number in both periods for a constant target. Applies only during service hours.","Geben Sie pro Zeitraum 1–{maxPlan} Busse ein. Mit derselben Zahl in beiden Zeiträumen bleibt das Ziel gleich. Gilt nur während der Betriebszeit.","Укажите от 1 до {maxPlan} автобусов на каждый период. Одинаковые числа дают постоянную цель. Настройка действует только в часы работы линии.","시간대마다 1~{maxPlan}대를 입력하세요. 두 시간대에 같은 수를 입력하면 목표 대수가 일정해집니다. 운행 시간에만 적용됩니다.","各時間帯に 1～{maxPlan} 台を入力します。両方を同じ台数にすると目標が一定になります。運行時間内だけ有効です。","Informe de 1 a {maxPlan} ônibus em cada período. Use o mesmo número nos dois períodos para manter a meta constante. Vale apenas no horário de operação."],
    planPaused: ["请先在自动化页面恢复调度。","請先在自動化頁面恢復排程。","Resume automation to edit the schedule.","Setzen Sie die Zuteilung zuerst unter „Automatik“ fort.","Сначала возобновите автоматизацию в разделе «Автоматика».","먼저 ‘자동 운영’에서 배차를 재개하세요.","先に「自動化」で配車を再開してください。","Primeiro, retome a distribuição de ônibus em “Automação”."],
    planApplied: ["已保存  ·  白天 {day} 辆  /  夜间 {night} 辆","已儲存  ·  白天 {day} 輛  /  夜間 {night} 輛","Saved  ·  Day {day}  /  Night {night}","Gespeichert · Tag {day} / Nacht {night}","Сохранено · Днём {day} / Ночью {night}","저장 완료 · 주간 {day}대 / 야간 {night}대","保存済み · 昼間 {day} 台 / 夜間 {night} 台","Salvo · Dia {day} / Noite {night}"],
    quietCut: ["当前目标低于基础配车。","目前目標低於基礎配車。","The current fleet target is below the day or night plan.","Die aktuelle Fahrzeugvorgabe liegt unter der Zahl im Tag- oder Nachtplan.","Текущее целевое число автобусов ниже плана на день или ночь.","현재 배차 목표가 주간 또는 야간 계획보다 낮습니다.","現在の目標台数は、昼間または夜間の計画より少なくなっています。","A meta atual de ônibus é menor do que a do plano diurno ou noturno."],
    fleetSharedLower: ["车场运力有限，本线分到的车辆少于需求。","車場運力有限，本線分到的車輛少於需求。","Available depot capacity limits this line's allocation.","Die verfügbare Kapazität der Busdepots begrenzt die Fahrzeugzuteilung für diese Linie.","Доступная вместимость автобусных парков ограничивает распределение: этой линии выделено меньше автобусов, чем требуется.","차고지의 여유 차량 수에 따라 이 노선에 배정할 수 있는 차량 수가 제한됩니다.","車庫で使える車両数が少ないため、この路線の配車台数が抑えられています。","A capacidade disponível nas garagens limita a alocação de ônibus desta linha."],
    repairVerified: ["已复查，站间路径和乘客连接已恢复","已複查，站間路徑和乘客連線已恢復","Checked again. Routing and passenger access restored","Geprüft. Fahrwege und Zugänge für Fahrgäste sind wieder nutzbar.","Проверено. Пути между остановками и доступ пассажиров восстановлены.","재점검 결과 정류장 간 경로와 승객 접근이 복구되었습니다","再確認の結果、バス停間の経路と乗客のアクセスが復旧しました","Verificação concluída. Trajetos entre pontos e acesso dos passageiros restabelecidos"],
    repairLimit: ["两次重算后仍有故障，请检查道路和站点","兩次重算後仍有故障，請檢查道路和站點","Still broken after two retries. Check roads and stops","Die Störung besteht nach zwei Versuchen weiter. Prüfen Sie Straßen und Haltestellen.","Проблема осталась после двух попыток. Проверьте дороги и остановки.","두 번 다시 계산했지만 문제가 남았습니다. 도로와 정류장을 확인하세요.","2 回やり直しても問題が解消しませんでした。道路と停留所を確認してください。","O problema continua após duas tentativas. Verifique as vias e os pontos."],
    stopMissing: ["站点缺失或线路不完整，请尝试“寻找替代站”","站點缺失或路線不完整。請嘗試尋找替代站。","Missing stop or incomplete line. Try Find a replacement","Die Linie ist unvollständig oder eine Haltestelle fehlt. Wählen Sie „Ersatzhaltestelle suchen“.","Линия неполная или не хватает остановки. Выберите поиск замены.","정류장이 누락되었거나 노선이 완성되지 않았습니다. 대체 정류장을 찾아보세요.","停留所がないか、路線が未完成です。代わりの停留所を探してください。","Falta um ponto ou a linha está incompleta. Use a opção “Procurar ponto substituto”."],
    repairPending: ["已请求重算，等待复查","已請求重算，等待複查","Routing requested. Awaiting verification","Neuberechnung angefordert. Prüfung steht aus.","Запрошен пересчёт пути. Ожидается проверка.","경로 재계산 요청 완료 · 재점검 대기 중","経路の再計算を依頼しました。再確認待ちです","Recálculo solicitado. Aguardando verificação"],
    compare: ["逐条比较","逐條比較","Compare lines","Vergleichen","Сравнить","비교","比較","Comparar"],
    closeCompare: ["返回方案总览","返回方案總覽","Back to overview","Zur Übersicht","К обзору","요약으로 돌아가기","概要に戻る","Visão geral"],
    compareHead: ["已选 {n} 条 · 预计覆盖 {pct}","已選 {n} 條 · 預計涵蓋 {pct}","{n} chosen · {pct} covered","{n} gewählt · {pct} abgedeckt","Выбрано линий: {n} · Ожидаемый охват: {pct}","{n}개 선택 · 예상 수요 충족률 {pct}","{n} 選択・{pct} カバー","{n} linhas selecionadas · {pct} de cobertura prevista"],
    comparing: ["正在计算","正在計算","Calculating","Wird berechnet","Идёт расчёт","계산 중","計算中","Calculando"],
    compareUse: ["预计使用（趟）","預計使用（趟）","Estimated trips","Geschätzte Fahrten","Оценка числа поездок","예상 통행 수","推計移動数","Estimativa de viagens"],
    compareLoss: ["去掉后少服务（趟）","去掉後少服務（趟）","Loss if removed","Wegfallende Fahrten ohne diese Linie","Потеря охвата без линии, поездок","제외 시 미충족 통행 수","除外すると直通で移動できなくなる件数","Viagens sem atendimento se a linha sair"],
    compareText: ["按实测出行估算直达。各条线可能服务同一趟出行。", "按實測旅次估算直達。各條路線可能服務同一旅次。", "Direct service estimated from observed trips. Lines can serve the same trip.", "Direktverbindungen aus beobachteten Fahrten geschätzt. Linien können dieselbe Fahrt abdecken.", "Прямое обслуживание оценено по наблюдаемым поездкам. Линии могут обслуживать одну поездку.", "실측 통행으로 직행을 추정합니다. 여러 노선이 같은 통행에 해당할 수 있습니다.", "観測した移動から直通を推計します。同じ移動に複数の路線が対応する場合があります。", "Atendimento direto estimado com viagens observadas. Várias linhas podem atender à mesma viagem."],
    insightHub: ["枢纽接送","樞紐接送","Hub shuttle","Zubringer zum Verkehrsknoten","Линия к транспортному узлу","허브 셔틀","ハブシャトル","Linha de ligação"],
    insightStrong: ["有出行依赖","有出行依賴","Adds coverage","Einzige Direktverbindung für einige Fahrten","Есть поездки без прямой альтернативы","일부 통행의 유일한 직통 노선","一部の移動で唯一の直通路線","Única linha direta em alguns trajetos"],
    insightAlt: ["可被替代","可被替代","Alternatives","Ersatz möglich","Есть замена","대체 가능","代替可能","Há alternativa"],
    insightTest: ["选入后计算","選入後計算","Include to estimate","Zur Berechnung auswählen","Выберите для расчёта","선택하면 계산","選択後に計算","Selecione para calcular"],
    insightPending: ["待评估","待評估","Pending","Bewertung ausstehend","Ожидает оценки","평가 대기","評価待ち","Aguardando avaliação"],
    insightEstimate: ["仅有估算","僅有估算","Estimate only","Nur Schätzungen","Только оценка","추정치만 있음","見積りのみ","Apenas estimativa"],
    filterAllLabel: ["所有候选","所有候選","All candidates","Alle Vorschläge","Все варианты","전체 후보","すべての候補","Todas as sugestões"],
    walkA: ["走到车站","走到車站","To stop","Zur Haltestelle","До остановки","정류장까지","停留所まで","Até o ponto"],
    walkB: ["换乘步行","換乘步行","Transfer","Beim Umsteigen","При пересадке","환승 시 도보 이동","乗り継ぎ","Na baldeação"],
    walkC: ["走到目的地","走到目的地","From stop","Zum Ziel","До места назначения","하차 후 목적지까지","降車後に目的地まで","Do ponto ao destino"],
    automaticDistance: ["自动估算","自動估算","Automatic","Automatisch schätzen","Оценивать автоматически","자동 추정","自動で推定","Estimar automaticamente"],
    automaticEffective: ["自动 · 约 {v} 米","自動 · 約 {v} 公尺","Automatic · approx. {v} m","Automatisch · ca. {v} m","Автоматически · около {v} м","자동 · 약 {v}m","自動・約{v}m","Automático · aprox. {v} m"],
    metersUnit: ["{v} 米","{v} 公尺","{v} m","{v} m","{v} м","{v}m","{v} m","{v} m"],
    directTrip: ["只坐一班车","只坐一班車","Direct only","Nur Direktfahrten","Только без пересадок","직통만","直通のみ","Só viagens diretas"],
    tripQuestion: ["优先照顾哪些出行？","優先照顧哪些出行？","Which trips matter most?","Welche Fahrten sollen Vorrang haben?","Какие поездки важнее для расчёта?","어떤 통행을 우선할까요?","どの移動を優先しますか？","Quais viagens devem ter prioridade?"],
    tuneTrip: ["选择“优先”后，规划会更看重这类出行。“次要”仍会参与计算。","選擇“優先”後，規劃會更看重這類出行。“次要”仍會參與計算。","High priority favors these trips. Low priority still includes them.","Hohe Priorität gewichtet diese Fahrten stärker. Auch bei niedriger Priorität werden sie berücksichtigt.","Высокий приоритет благоприятствует этим поездкам. Низкий приоритет по-прежнему включает их.","우선순위가 높을수록 그 통행에 맞는 노선을 우선합니다. 우선순위가 낮아도 통행은 계산에 포함됩니다.","優先度を上げると、その移動に対応する路線が選ばれやすくなります。優先度を下げても計算には含まれます。","Alta prioridade favorece essas viagens, mas a baixa prioridade ainda as inclui."],
    basedOn: ["参考本城的 {n} 趟实测出行","參考本城的 {n} 趟實測出行","Based on {n} recorded trips","Aus {n} erfassten Fahrten","По {n} наблюдаемым поездкам","기록된 통행 {n}건 기준","記録した {n} 件の移動に基づく","Com base em {n} viagens registradas"],
    lowData: ["暂时没有实测出行","暫時沒有實測出行","No recorded trips yet","Noch keine Fahrten erfasst","Пока нет записанных поездок","아직 기록한 통행이 없습니다","移動はまだ記録されていません","Ainda não há viagens registradas"],
    suggestPending: ["正在核对所选线路。等覆盖结果更新后再比较。","正在核對所選路線。等涵蓋結果更新後再比較。","Wait for the current selection to finish calculating before comparing.","Auswahl wird geprüft. Warten Sie mit dem Vergleich, bis die Abdeckung aktualisiert ist.","Проверяем выбранные линии. Дождитесь обновления охвата перед сравнением.","선택한 노선을 확인하고 있습니다. 수요 충족률이 갱신되면 비교하세요.","選択した路線を確認中です。カバー率が更新されてから比較してください。","Verificando as linhas selecionadas. Aguarde a atualização da cobertura para comparar."],
    suggestNoData: ["可以先按住宅、岗位和学校估算。实测出行积累后再比较新方案。","可以先按住宅、崗位和學校估算。實測出行積累後再比較新方案。","Start from homes, jobs and schools. Compare again after collecting trips.","Nutzen Sie zunächst Schätzungen anhand von Wohnungen, Arbeitsplätzen und Schulen. Vergleichen Sie die Pläne, sobald Fahrten erfasst wurden.","Сначала можно оценить спрос по жилью, рабочим местам и школам. Сравните планы, когда накопятся записи о поездках.","먼저 주거지, 일자리, 학교를 기준으로 수요를 추정할 수 있습니다. 실제 통행 기록이 쌓이면 새 계획과 비교하세요.","まずは住宅、職場、学校から需要を推定できます。移動記録が集まってから新しい計画と比較してください。","Comece estimando a demanda com base em moradias, empregos e escolas. Compare o novo plano quando houver registros de viagens."],
    planScope: ["只改这座城市。保存会清空旧预览，已经建好的线路不变。","只改這座城市。儲存會清空舊預覽，已經建好的路線不變。","Only this city changes. Saving clears the preview and keeps existing lines.","Änderungen gelten nur für diese Stadt. Beim Speichern wird die Vorschau verworfen. Bestehende Linien bleiben.","Настройки меняются только для этого города. Сохранение сбрасывает предпросмотр. Действующие линии сохраняются.","이 도시의 설정만 바뀝니다. 저장하면 미리보기가 지워지며 기존 노선은 유지됩니다.","設定の適用先はこの街だけです。保存するとプレビューが消えます。既存路線は維持されます。","Só as configurações desta cidade mudam. Salvar limpa a prévia e mantém as linhas existentes."],
    precision: ["精细调整","精細調整","Fine tuning","Feines Tuning","Тонкая настройка","세부 조정","ファインチューニング","Ajuste fino"],
    sDemand: ["实测出行和通勤估算","實測出行和通勤估算","Recorded and estimated demand","Erfasste Fahrten und geschätzte Pendlerwege","Записи поездок и оценка регулярных поездок","기록된 통행과 통근·통학 추정치","移動記録と通勤・通学の推計","Viagens registradas e estimativas de deslocamento"],
    sStops: ["站点与步行距离","站點與步行距離","Stops and walking","Haltestellen und Fußwege","Остановки и пешие переходы","정류장과 도보 거리","停留所と徒歩距離","Pontos e distâncias a pé"],
    sNetwork: ["线路与绕行限制","路線與繞行限制","Network and detours","Linien und Umweggrenzen","Линии и ограничения объезда","노선 및 우회 제한","路線と迂回の制限","Linhas e limites de desvio"],
    reviewPlan: ["调整后重新预览","調整後重新預覽","Recalculate after saving","Vorschau nach Änderungen aktualisieren","Обновить предпросмотр после изменений","조정 후 미리보기 갱신","調整後にプレビューを更新","Atualizar prévia após os ajustes"],
    dispatchChanged: ["这一时段调整发车间隔 {n} 次","這一時段調整發車間隔 {n} 次","{n} interval changes in this period","Taktänderungen in diesem Zeitraum · {n}","Изменений интервала за период · {n}","이 기간 배차 간격 변경 {n}회","この期間の運行間隔の変更 {n}回","Alterações de intervalo no período · {n}"],
    signFallback: ["公交站牌","公車站牌","Bus stop sign","Bushaltestellenschild","Знак автобусной остановки","버스 정류장 표지판","バス停標識","Placa de ponto de ônibus"],
    roofFallback: ["带顶棚的候车亭","遮蔽式公車站","Bus shelter","Wartehäuschen","Остановочный павильон","지붕이 있는 버스 정류장 대기 시설","屋根付きバス停","Abrigo de ônibus"],
    autoMain: ["自动化状态","自動化狀態","Automation status","Status der Automatik","Состояние автоматизации","자동 운영 상태","自動化の状態","Estado da automação"],
    autoPause: ["暂停自动化","暫停自動化","Pause automation","Automatik pausieren","Приостановить автоматизацию","자동 운영 일시 정지","自動化を一時停止","Pausar a automação"],
    autoResume: ["恢复自动化","恢復自動化","Resume automation","Automatik fortsetzen","Возобновить автоматизацию","자동 운영 재개","自動化を再開","Retomar a automação"],
    pauseHelp: ["暂停自动调车、修复和规划。公交继续运营。重新载入城市后会按已保存的设置运行。","暫停自動配車、修復及規劃。公車照常營運。重新載入城市後會套用已儲存的設定。","Pauses automatic dispatch changes, repairs and planning. Buses keep running. Reloading the city restores your saved preferences.","Pausiert die automatische Fahrzeugzuteilung, Reparaturen und Planung. Die Busse fahren weiter. Beim erneuten Laden der Stadt gelten wieder die gespeicherten Einstellungen.","Приостанавливает автоматическое распределение автобусов, ремонт и планирование. Автобусы продолжают ходить. После загрузки города действуют сохранённые настройки.","자동 배차 조정, 복구 및 계획을 일시 정지합니다. 버스 운행은 계속됩니다. 도시를 다시 불러오면 저장된 설정이 적용됩니다.","自動配車の調整、修復、路線計画を一時停止します。バスは運行を続けます。街を読み込み直すと、保存した設定に戻ります。","Pausa os ajustes automáticos de frota, os reparos e o planejamento. Os ônibus continuam circulando. Ao recarregar a cidade, voltam a valer as configurações salvas."],
    autoStopped: ["自动化已暂停，直到手动恢复或重新载入城市。","自動化已暫停，直到手動恢復或重新載入城市。","Automation paused until you resume it or reload the city.","Die Automatik bleibt pausiert, bis Sie sie fortsetzen oder die Stadt neu laden.","Автоматизация приостановлена до возобновления вручную или повторной загрузки города.","직접 재개하거나 도시를 다시 불러올 때까지 자동 운영이 일시 정지됩니다.","再開するか街を読み込み直すまで、自動化は一時停止します。","A automação fica pausada até você retomá-la ou recarregar a cidade."],
    autoSome: ["自动维护已暂停，请检查日志","自動維護已暫停，請檢查日誌","Automatic maintenance paused. Check the log.","Automatische Wartung wegen eines Fehlers pausiert. Prüfen Sie das Protokoll.","Автоматическое обслуживание приостановлено. Проверьте журнал.","자동 유지 관리가 일시 중지되었습니다. 로그를 확인하세요.","エラーにより自動メンテナンスを一時停止しました。ログを確認してください。","Manutenção automática pausada. Confira o registro."],
    autoLive: ["按当前设置运行","按當前設定執行","Using current settings","Mit aktuellen Einstellungen aktiv","Работает с текущими настройками","현재 설정으로 실행 중","現在の設定で実行中","Em execução com as configurações atuais"],
    autoOff: ["自动操作已关闭","自動操作已關閉","Automation off","Automatik deaktiviert","Автоматизация отключена","자동 운영 꺼짐","自動化は無効です","Automação desativada"],
    agoHour: ["{hr} 小时 {min} 分前","{hr} 小時 {min} 分前","{hr}h {min}m ago","Vor {hr}h {min}m","{hr} ч {min} мин назад","{hr}h {min}m 전","{hr}h {min}m 前に","{hr}h {min}m atrás"],
    leftHour: ["约 {hr} 小时 {min} 分后","約 {hr} 小時 {min} 分後","In ~{hr}h {min}m","In etwa {hr} Std. {min} Min.","Примерно через {hr} ч {min} мин","약 {hr}시간 {min}분 후","約 {hr} 時間 {min} 分後","Em cerca de {hr} h {min} min"],
    clockLast: ["上次检查","上次檢查","Last check","Letzter Check","Последняя проверка","마지막 확인","最終チェック","Última verificação."],
    clockNext: ["下次检查","下次檢查","Next check","Nächster Check","Следующая проверка","다음 점검","次のチェック","Próxima verificação."],
    clockPlan: ["最早再次推荐","下次可推薦時間","Earliest next suggestion","Nächste Vorschläge frühestens","Следующие предложения не ранее чем","다음 추천 가능 시점","次回の提案が可能になる時刻","Próxima sugestão possível"],
    noScan: ["尚未检查","尚未檢查","Not checked","Noch nicht geprüft","Проверок ещё не было","아직 확인하지 않음","未確認","Ainda sem verificação"],
    timeOff: ["未启用","未啟用","Off","Aus","Выключено","꺼짐","オフ","Desativado"],
    clockReady: ["条件满足后","條件滿足後","When ready","Sobald die Bedingungen erfüllt sind","Когда условия будут выполнены","조건 충족 시","条件を満たした時点","Quando as condições forem atendidas"],
    clockWait: ["暂停中","暫停中","Paused","Pausiert","На паузе","일시 정지","一時停止中","Em pausa"],
    agoMin: ["{n} 分钟前","{n} 分鐘前","{n} min ago","Vor {n} Min.","{n} мин назад","{n}분 전","{n} 分前","Há {n} min"],
    leftMin: ["约 {n} 分钟后","約 {n} 分鐘後","In ~{n} min","In etwa {n} Min.","Примерно через {n} мин","약 {n}분 후","約 {n} 分後","Em cerca de {n} min"],
    justNow: ["刚刚","剛剛","Just now","Gerade eben","Только что","방금","たった今","Agora mesmo"],
    autoNote: ["以上为游戏时间。关闭面板、有新出行记录且没有保留的手动预览时，才会自动推荐线路。","以上為遊戲時間。關閉面板、有新的出行紀錄且未保留手動預覽時，才會自動推薦路線。","Game time. Suggestions require new trips, a closed panel and no manual preview.","Alle Zeiten gelten im Spiel. Neue Vorschläge erfordern neue Fahrten, ein geschlossenes Fenster und keine gespeicherte manuelle Vorschau.","Указано игровое время. Для новых предложений нужны новые записи о поездках, закрытая панель и отсутствие ручного предпросмотра.","게임 내 시간 기준입니다. 새 통행 기록이 있고 창이 닫혀 있으며 수동 미리보기가 없을 때만 노선을 추천합니다.","ゲーム内の時刻です。新しい移動記録があり、パネルが閉じていて手動プレビューがない場合にのみ提案します。","Horários do jogo. As sugestões exigem novas viagens registradas, painel fechado e nenhuma prévia manual ativa."],
    autoDraft: ["已保留手动预览，自动推荐已暂停。","已保留手動預覽，暫停自動推薦。","Manual preview retained. Automatic suggestions paused.","Die manuelle Vorschau bleibt erhalten. Automatische Vorschläge sind pausiert.","Ручной предпросмотр сохранён. Автоподбор линий приостановлен.","수동 미리보기가 남아 있어 자동 추천을 일시 중지했습니다.","手動プレビューを保持しているため、自動提案を一時停止しています。","A prévia manual foi mantida. As sugestões automáticas estão pausadas."],
    waitNew: ["还在等新出行记录。","還在等新出行記錄。","Waiting for new trips.","Warten auf neue Fahrtdaten.","Ожидание новых записей о поездках.","새 통행 기록을 기다리는 중입니다.","新しい移動記録を待っています。","Aguardando novos registros de viagens."],
    helpAuto: ["只管理模组线路。单独指定过调车方式的线路优先使用自己的设置。","只管理模組路線。單獨指定過調車方式的路線優先使用自己的設定。","Only managed lines are affected. Individual dispatch settings take priority.","Gilt nur für verwaltete Linien. Einstellungen der einzelnen Linien haben Vorrang.","Действует только на управляемых линиях. Индивидуальные настройки имеют приоритет.","모드가 관리하는 노선에만 적용됩니다. 노선별 배차 설정이 우선합니다.","管理中の路線だけに適用されます。路線ごとの配車設定が優先されます。","Afeta apenas as linhas gerenciadas. As configurações de cada linha têm prioridade."],
    history: ["本次读档的操作记录","本次載入後的操作記錄","Activity since loading","Änderungen seit dem Laden","Действия после загрузки","불러온 뒤 활동 기록","読み込み後の操作履歴","Atividade desde o carregamento"],
    historyNone: ["尚无自动规划或修复记录。这里会保留最近 12 条。","尚無自動規劃或修復記錄。這裡會保留最近 12 條。","No activity yet. The most recent 12 events appear here.","Noch keine Aktivität. Die letzten 12 Ereignisse erscheinen hier.","Действий пока нет. Здесь будут отображаться последние 12 событий.","아직 기록이 없습니다. 최근 활동 최대 12개를 표시합니다.","記録はまだありません。直近の操作を最大 12 件表示します。","Ainda não há registros de planejamento ou reparo automático. Os últimos 12 eventos aparecem aqui."],
    pausedNow: ["已暂停模组调车和线网维护","已暫停模組調車和線網維護","Paused dispatch and maintenance","Fahrzeugzuteilung und Wartung pausiert","Распределение автобусов и обслуживание приостановлены","배차와 유지보수 일시 정지","配車と保守を一時停止","Distribuição de ônibus e manutenção pausadas"],
    resumedNow: ["已恢复原有自动化设置","已恢復原有自動化設定","Resumed saved automation settings","Vorherige Automatikeinstellungen wieder aktiviert","Прежние настройки автоматизации восстановлены","기존 자동 운영 설정으로 재개했습니다","以前の設定で自動化を再開しました","Automação retomada com as configurações anteriores"],
    repairRequested: ["已请求游戏重算故障线路的路径","已請求遊戲重算故障路線的路徑","Requested routing for a broken line","Neuberechnung des Fahrwegs der gestörten Linie beim Spiel angefordert","Игра получила запрос на пересчёт пути проблемной линии","문제가 있는 노선의 경로 재계산을 게임에 요청했습니다","問題のある路線の経路を再計算するようゲームに要求しました","Recálculo do trajeto da linha com falha solicitado ao jogo"],
    suggestReady: ["推荐方案已更新，等待你选择","推薦方案已更新，等待你選擇","Recommendations ready for review","Vorschläge aktualisiert. Wählen Sie die gewünschten Linien aus.","Предложения обновлены. Выберите линии.","추천이 갱신되었습니다. 노선을 선택하세요.","提案を更新しました。路線を選んでください。","Sugestões atualizadas. Escolha as linhas."],
    startPlan: ["发现新增出行，开始计算线路","發現新增出行，開始計算路線","New trips found. Planning started","Neue Fahrten erfasst. Linienvorschläge werden berechnet.","Записаны новые поездки. Начат подбор линий.","새 통행이 기록되어 추천 노선을 계산합니다.","新しい移動記録に基づいて路線候補を計算中です。","Novas viagens registradas. Calculando sugestões de linhas."],
    partialPlan: ["部分旧线无法评估，本轮只给建议","部分舊線無法評估，本輪只給建議","Some existing lines could not be assessed. Suggestions only.","Einige bestehende Linien konnten nicht bewertet werden. Diesmal nur Vorschläge.","Не все существующие линии удалось оценить. В этот раз доступны только предложения.","일부 기존 노선을 평가할 수 없어 이번에는 추천만 제공합니다.","一部の既存路線を評価できなかったため、今回は提案のみです。","Não foi possível avaliar todas as linhas existentes. Desta vez, apenas sugestões."],
    repeatPlan: ["发现一处缺口，下轮再次核对","發現一處缺口，下輪再次核對","Gap detected. Checking again next cycle","Versorgungslücke erkannt. Erneute Prüfung im nächsten Durchgang.","Обнаружен пробел в покрытии. Он будет проверен повторно в следующем цикле.","수요가 충족되지 않은 구간을 발견했습니다. 다음 점검 때 다시 확인합니다.","直通で移動できない区間を検出しました。次回もう一度確認します。","Foi encontrada uma lacuna na cobertura. Ela será verificada novamente no próximo ciclo."],
    noImprovement: ["没有找到能增加覆盖的线路","沒有找到能增加涵蓋的路線","No line improved coverage","Keine Linie gefunden, die die Abdeckung verbessert","Не найдено линий, расширяющих охват","수요 충족률을 높일 수 있는 노선을 찾지 못했습니다","カバー率が上がる路線は見つかりませんでした","Nenhuma linha encontrada para ampliar a cobertura"],
    addRequested: ["两次发现同一缺口，已请求追加一条线","兩次發現同一缺口，已請求追加一條線","Gap found twice. Requested one extra line","Dieselbe Lücke zweimal gefunden. Eine zusätzliche Linie wurde angefordert.","Пробел обнаружен дважды. Запрошено добавление одной линии.","같은 서비스 공백이 두 번 확인되어 노선 하나를 추가하도록 요청했습니다.","同じ不足を 2 回確認し、路線を 1 本追加するよう要求しました。","A lacuna foi detectada duas vezes. Foi solicitada uma linha adicional."],
    autoError: ["自动维护遇到错误，已暂停","自動維護遇到錯誤，已暫停","Maintenance paused after an error","Automatische Wartung wegen eines Fehlers pausiert","Автоматическое обслуживание приостановлено из-за ошибки","오류로 자동 유지 관리가 일시 중지되었습니다","エラーにより自動メンテナンスを一時停止しました","Manutenção automática pausada devido a um erro"],
    permitAuto: ["允许模组做哪些事？","允許模組做哪些事？","What may the mod do?","Was darf die Mod tun?","Какие действия разрешены моду?","모드에 허용할 작업","MODに許可する操作","O que o mod pode fazer?"],
    permitNote: ["开启前会再请你确认。关闭立即生效。","開啟前會再請你確認。關閉立即生效。","Enabling requires confirmation. Turning off takes effect immediately.","Zum Einschalten ist eine Bestätigung nötig. Das Ausschalten wirkt sofort.","Для включения нужно подтверждение. Выключение действует сразу.","켜려면 확인이 필요하며, 끄면 즉시 적용됩니다.","有効にするには確認が必要です。無効化はすぐに反映されます。","A ativação exige confirmação. A desativação é imediata."],
    autoSuggestTitle: ["自动推荐新线路","自動推薦新路線","Suggest new routes","Neue Linien automatisch vorschlagen","Автоматически предлагать новые линии","새 노선 자동 추천","新路線を自動提案","Sugerir novas linhas automaticamente"],
    autoRepairTitle: ["修复持续中断的线路","修復持續中斷的路線","Repair persistent route disruptions","Dauerhaft unterbrochene Linien reparieren","Восстанавливать линии с длительным разрывом пути","연결이 계속 끊긴 노선 복구","経路の途切れが続く路線を修復","Corrigir linhas com interrupções persistentes"],
    autoExpandTitle: ["允许自动增建线路","允許自動增建路線","Allow automatic construction","Automatisches Hinzufügen von Linien erlauben","Разрешить автоматическое добавление линий","노선 자동 추가 허용","路線の自動追加を許可","Permitir a criação automática de linhas"],
    deepDiagnosticsTitle: ["记录乘客寻路日志","記錄乘客尋路日誌","Log passenger routing","Fahrgastwege protokollieren","Записывать расчёт путей пассажиров в журнал","승객 경로 계산을 로그에 기록","乗客の経路計算をログに記録","Registrar o cálculo de trajetos dos passageiros"],
    filterAll: ["当前名单","目前清單","In this list","In dieser Liste","В этом списке","현재 목록","一覧","Nesta lista"],
    filterPicked: ["已选","已選","Selected","Ausgewählt","Выбрано","선택됨","選択済み","Selecionadas"],
    filterLeft: ["未选","未選","Not selected","Nicht ausgewählt","Не выбрано","선택 안 됨","未選択","Não selecionadas"],
    filterValue: ["按对出行覆盖的影响排序","依對出行涵蓋的影響排序","Sort by coverage impact","Nach Auswirkung auf die Abdeckung sortieren","Сортировать по влиянию на охват поездок","수요 충족률에 미치는 영향순","カバー範囲への影響順","Ordenar pelo impacto na cobertura"],
    sortDefault: ["恢复原排序","恢復原排序","Restore default order","Standardsortierung wiederherstellen","Вернуть исходный порядок","기본 순서로 돌아가기","元の並び順に戻す","Restaurar a ordem padrão"],
    selectionGuide: ["点线路看地图，点右侧按钮决定建不建。","點路線看地圖，點右側按鈕決定建不建。","Pick a row for its map. Use the button to include it.","Linie anklicken, um sie auf der Karte zu sehen. Mit der Schaltfläche in die Auswahl aufnehmen.","Нажмите на линию, чтобы увидеть её на карте. Кнопка рядом включает линию в план.","노선을 누르면 지도에 표시됩니다. 옆의 버튼으로 계획에 포함하세요.","路線をクリックすると地図に表示します。隣のボタンで計画に含めます。","Clique na linha para vê-la no mapa. Use o botão ao lado para decidir se a linha será criada."],
    selectedYes: ["取消选择","取消選擇","Deselect","Abwählen","Исключить","선택 해제","選択解除","Desmarcar"],
    selectedNo: ["选入方案","選入方案","Include","Auswählen","Выбрать","선택","選択","Selecionar"],
    nextChoice: ["可先试选，再比较取消它会少覆盖多少趟。","可先試選，再比較取消它會少涵蓋多少趟。","Include this line to measure its impact.","Nehmen Sie diese Linie in die Auswahl auf, um ihre Wirkung zu prüfen.","Включите эту линию в план, чтобы оценить её вклад.","이 노선을 포함한 뒤 제외할 때 감소하는 수요 충족량을 비교할 수 있습니다.","試しに路線を選択し、除外した場合にカバーできなくなる移動数を比較できます。","Selecione esta linha para comparar quantas viagens perderiam cobertura se ela fosse retirada da seleção."],
    rankStrong: ["有出行依赖","有出行依賴","Adds coverage","Fahrten ohne Alternative","Есть поездки без альтернативы","이 노선만으로 충족되는 통행 있음","代替できない移動あり","Há viagens sem alternativa"],
    rankExtra: ["有其他走法","有其他走法","Alternatives exist","Alternativen vorhanden","Есть другие варианты","다른 경로 있음","別の経路あり","Há outras opções"],
    rankOverlap: ["与原线相近","與原線相近","Similar service","Bestehender Linie ähnlich","Похожа на существующую линию","기존 노선과 유사","既存路線に類似","Semelhante a uma linha existente"],
    tripShare: ["预计服务 {n} 趟 · 去掉后少 {k} 趟","預計服務 {n} 趟 · 去掉後少 {k} 趟","{n} assigned · {k} lost if removed","Geschätzte Fahrten {n} · Ohne Linie entfallen {k}","Ожидается поездок {n} · Без линии останутся без обслуживания {k}","예상 통행 {n}건 · 제외 시 {k}건 감소","推定利用 {n}件・除外すると {k}件減少","Viagens previstas {n} · Perda sem a linha {k}"],
    linePurpose: ["这条线服务谁？","這條線服務誰？","Why consider this line?","Wem dient diese Linie?","Кого обслуживает эта линия?","이 노선의 이용 대상","この路線の利用者","Quem esta linha atende?"],
    kindTrunk: ["连接主要客流方向，沿途设站接送乘客。","連線主要客流方向，沿途設站接送乘客。","Serves major travel flows with stops along the way.","Bedient die wichtigsten Verkehrsströme mit Halten entlang der Strecke.","Обслуживает основные потоки, останавливаясь на пути.","주요 통행 구간을 따라 정차하는 노선입니다.","主な移動経路に沿って停車する路線です。","Atende os principais fluxos com paradas ao longo do trajeto."],
    kindLong: ["连接相距较远的地区，适合跨区出行。","連線相距較遠的地區，適合跨區出行。","Links distant areas for longer trips.","Verbindet weiter entfernte Gebiete für längere Fahrten.","Связывает отдаленные районы для более длительных поездок.","먼 지역을 잇는 장거리 노선입니다.","離れた地域を結ぶ長距離の路線です。","Conecta regiões distantes para viagens entre regiões."],
    kindShort: ["从附近社区接送乘客到干线换乘。","從附近社區接送乘客到幹線換乘。","Feeds local riders into the main network.","Bringt Fahrgäste aus nahe gelegenen Wohngebieten zu einer Hauptlinie, wo sie umsteigen können.","Подвозит пассажиров из близлежащих районов к магистральным линиям для пересадки.","인근 지역의 승객을 간선 정류장까지 연결하여 환승할 수 있도록 합니다.","近隣地区から幹線のバス停まで乗客を運び、幹線へ乗り継げるようにします。","Leva passageiros dos bairros próximos a pontos de baldeação com as linhas troncais."],
    kindFast: ["减少沿途停站，方便较远距离的出行。","減少沿途停站，方便較遠距離的出行。","Fewer stops for longer journeys.","Weniger Halte für längere Fahrten.","Меньше остановок для поездок на большие расстояния.","장거리 통행을 위해 일부 정류장을 건너뜁니다.","長距離の移動用に停車回数を減らします。","Tem menos paradas para viagens longas."],
    kindHub: ["围绕你选的固定终点安排接送。","圍繞你選的固定終點安排接送。","Serves your chosen terminal.","Bedient den gewählten Verkehrsknoten.","Обслуживает выбранный пересадочный узел.","선택한 교통 거점을 연결합니다.","選んだ交通拠点に接続します。","Atende o terminal selecionado."],
    impactAssigned: ["预计使用这条线","預計使用這條線","Estimated trips using this line","Geschätzte Fahrten auf dieser Linie","Оценка числа поездок с этой линией","이 노선을 이용할 것으로 예상되는 통행 수","この路線を使う推計移動数","Estimativa de viagens que usam esta linha"],
    impactLoss: ["取消后少覆盖","取消後少涵蓋","Lost without this line","Fahrten, die ohne diese Linie nicht erreichbar wären","Поездки, которые потеряются без этой линии","이 노선이 없으면 이용할 수 없는 통행","この路線がないと対応できない移動","Viagens que ficariam sem atendimento"],
    tripUnit: ["{n} 趟","{n} 趟","{n} trips","{n} Fahrten","Поездок: {n}","통행 {n}건","移動 {n} 件","{n} viagens"],
    impactDetails: ["估算说明","估算說明","How to read these estimates","Wie man diese Schätzungen liest","Как читать эти оценки","추정치 해석 방법","これらの見積もりを読む方法","Como ler essas estimativas"],
    impactExplain: ["根据实测出行估算。有其他直达线路的出行不计入损失。", "依實測出行估算。有其他直達路線的旅次不計入損失。", "Based on observed trips. Trips with another direct line keep service.", "Aus beobachteten Fahrten geschätzt. Eine andere Direktlinie erhält die Verbindung.", "Оценка по наблюдаемым поездкам. Другая прямая линия сохраняет обслуживание.", "실측 통행을 바탕으로 추정합니다. 다른 직행 노선이 있는 통행은 유지됩니다.", "観測した移動を基に推計します。他に直通路線があれば利用できます。", "Com base nas viagens observadas. Outra linha direta mantém o atendimento."],
    fleetGuess: ["计划用车 · 白天 {d} 辆，夜间 {n} 辆","預計配車：白天 {d} 輛、夜間 {n} 輛","Plan · {d} buses by day, {n} at night","Geplante Busse · Tags {d} / nachts {n}","План выпуска · Днём {d} / ночью {n}","계획 차량 · 주간 {d}대 / 야간 {n}대","配車計画・昼 {d}台／夜 {n}台","Frota prevista · Dia {d} / noite {n}"],
    stopEnds: ["第 1 站至第 {n} 站往返","第 1 站至第 {n} 站往返","Out and back to stop {n}","Von der ersten Haltestelle bis Halt {n} und zurück","От первой остановки до остановки {n} и обратно","첫 정류장에서 {n}번째 정류장까지 왕복","最初のバス停から{n}番目まで往復","Ida e volta do primeiro ponto ao ponto {n}"],
    stopPair: ["{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}","{a}  ↔  {b}"],
    repeatStop: ["终点方向以最远站示意，完整路线见停靠顺序。","終點方向以最遠站示意，完整路線見停靠順序。","The farthest stop indicates direction. See the stop list for the full loop.","Der weiteste Stopp zeigt Richtung an. Siehe die Stopliste für die komplette Schleife.","Самая дальняя остановка указывает направление. Полный маршрут см. в списке остановок.","가장 먼 정류장은 노선의 방향을 보여 줍니다. 전체 왕복 경로는 정류장 순서에서 확인하세요.","最も遠いバス停で路線の方向を示しています。往復の全経路は停車順で確認できます。","A parada mais distante indica direção, veja a lista de paradas para o ciclo completo."],
    nearLabel: ["起点与最远站","起點與最遠站","First and farthest stops","Erste und entfernteste Haltestelle","Начальная и самая дальняя остановки","기점과 가장 먼 정류장","起点と最も遠いバス停","Ponto inicial e ponto mais distante"],
    editGuide: ["选中站点可在地图上定位。修改后先更新预览，再决定是否建线。","選中站點可在地圖上定位。修改後先更新預覽，再決定是否建線。","Select a stop to locate it on the map. Update the preview before deciding whether to build.","Wählen Sie eine Haltestelle, um sie auf der Karte zu sehen. Aktualisieren Sie nach Änderungen die Vorschau, bevor Sie die Linie erstellen.","Выберите остановку, чтобы найти её на карте. После правок обновите предпросмотр и решите, создавать ли линию.","정류장을 선택하면 지도에 위치가 표시됩니다. 변경 후 미리보기를 갱신하고 노선을 만들지 결정하세요.","バス停を選ぶと地図上で確認できます。変更後はプレビューを更新し、路線を作成するか決めてください。","Selecione um ponto para localizá-lo no mapa. Após editar, atualize a prévia antes de decidir se quer criar a linha."],
    hubPrompt: ["哪些枢纽需要专线？","哪些樞紐需要專線？","Which terminals need a shuttle?","Welche Verkehrsknoten sollen durch Zubringerlinien angebunden werden?","От каких транспортных узлов нужны автобусные линии?","어느 교통 거점에 연결 버스가 필요한가요?","連絡バスを計画する交通拠点を選んでください。","Quais terminais precisam de linhas de ligação?"],
    styleScope: ["新站使用勾选的样式，复用站点保留原样。","新站採用已勾選的樣式，重用站點保留原樣。","New stops use selected styles. Reused stops keep their style.","Neue Haltestellen verwenden ausgewählte Haltestellenmodelle. Wiederverwendete Haltestellen behalten ihr bisheriges Modell.","Новые остановки используют выбранные стили. Существующие сохраняют облик.","새 정류장은 선택한 유형을 사용하고 기존 정류장은 그대로 유지됩니다.","新設には選択したスタイルを使い、既存の停留所は元のスタイルを保ちます。","Novos pontos usam os estilos escolhidos. Pontos reutilizados mantêm seu estilo."],
    styleNone: ["没有找到可选的站台样式。","找不到可用的公車站樣式。","No compatible styles were found.","Keine kompatiblen Haltestellenstile gefunden.","Подходящего оформления для остановок не найдено.","사용할 수 있는 정류장 유형을 찾지 못했습니다.","利用できる停留所の外観が見つかりませんでした。","Nenhum estilo compatível de ponto foi encontrado."],
    hubScope: ["选定一端，另一端和沿途站点按出行需求规划。重新预览后逐条决定是否生成。","選定一端，另一端和沿途站點按出行需求規劃。重新預覽後逐條決定是否生成。","Fix one end. Demand determines the other end and stops. Choose which lines to build after recalculating.","Ein Linienende ist fest. Die Nachfrage bestimmt das andere Ende und die Haltestellen. Nach der Neuberechnung können Sie die gewünschten Linien auswählen.","Одна конечная фиксирована. Спрос определяет вторую конечную и промежуточные остановки. После пересчёта выберите линии для создания.","한쪽 종점을 고정하고 수요에 따라 다른 종점과 중간 정류장을 정합니다. 계산한 뒤 만들 노선을 선택하세요.","片方の終点を固定し、需要に応じて反対側の終点と停留所を決めます。再計算後に作成する路線を選びます。","Uma extremidade fica fixa no terminal. A demanda de viagens determina a outra extremidade e os pontos ao longo da linha. Recalcule a prévia e escolha quais linhas criar."],
    chosenCount: ["已选 {n} / {total}","已選 {n} / {total}","{n} of {total} selected","{n} von {total} ausgewählt","Выбрано: {n} из {total}","{total}개 중 {n}개 선택","{total} 件中 {n} 件を選択","{n} de {total} selecionados."],
    selectedMark: ["已选择","已選擇","Selected","Gewählt","Выбрано","선택됨","選択中","Selecionado"],
    chooseMark: ["选择","選擇","Select","Wählen","Выбрать","선택","選択","Escolher"],
    selectEvery: ["全选","全選","Select all","Wählen Sie alle","Выберите все","모두 선택","全て選択","Selecione todos."],
    selectNone: ["清空选择","清空選擇","Clear","Auswahl aufheben","Снять все отметки","선택 해제","クリア","Limpar seleção"],
    dangerHead: ["要移除哪些内容？","要移除哪些內容？","What should be removed?","Was soll entfernt werden?","Что удалить?","무엇을 삭제할까요?","何を削除しますか？","O que deseja remover?"],
    dangerNote: ["建议先另存城市。下面每一项都会先核对影响范围，确认后才执行。","建議先另存城市。下面每一項都會先核對影響範圍，確認後才執行。","Save a copy first. Review the scope before confirming removal.","Legen Sie zuerst eine Kopie des Spielstands an. Prüfen Sie vor dem Löschen, was betroffen ist.","Сначала сохраните копию города. Перед удалением проверьте выбранный объём очистки.","먼저 도시를 다른 파일로 저장하세요. 삭제를 확정하기 전에 범위를 확인하세요.","先に街のセーブを複製し、削除を確定する前に対象範囲を確認してください。","Salve uma cópia da cidade primeiro. Confira o que será excluído antes de confirmar."],
    dangerLines: ["移除模组管理的可删除线路，保留受保护线路。","移除模組管理的可刪除路線，保留受保護路線。","Remove eligible managed routes. Protected routes stay.","Löschbare, vom Mod verwaltete Linien entfernen. Geschützte Linien bleiben bestehen.","Удаляются только линии под управлением мода, которые допускается удалить. Защищённые линии сохраняются.","모드가 관리하는 노선 중 삭제할 수 있는 노선만 제거합니다. 보호된 노선은 유지됩니다.","MOD が管理する路線のうち、削除できるものを削除します。保護中の路線は残ります。","Remove as linhas elegíveis gerenciadas pelo mod. As linhas protegidas ficam."],
    dangerCityBusLines: ["包括手绘公交线路和受保护公交线路。", "包括手動建立的公車路線及受保護的公車路線。", "Includes player-built and protected bus lines.", "Umfasst selbst erstellte und geschützte Buslinien.", "Включает созданные игроком и защищённые автобусные маршруты.", "플레이어가 만든 버스 노선과 보호된 버스 노선을 포함합니다.", "プレイヤーが作成したバス路線と保護されたバス路線も含みます。", "Inclui linhas de ônibus criadas pelo jogador e linhas protegidas."],
    dangerStops: ["也会删除玩家手动放置的路边公交站。使用这些站的线路会受到影响。","也會刪除玩家手動設置的路邊公車站。使用這些站的路線會受影響。","Also deletes manually placed roadside bus stops. Routes using those stops are affected.","Auch manuell platzierte Bushaltestellen am Straßenrand werden entfernt. Linien, die sie nutzen, sind betroffen.","Удаляются и размещённые вручную уличные автобусные остановки. Это может нарушить работу линий, которые на них останавливаются.","플레이어가 도로변에 직접 설치한 버스 정류장도 삭제합니다. 해당 정류장을 사용하는 노선에 영향이 있습니다.","手動で設置した道路沿いのバス停も削除します。これらを利用している路線に影響が出ます。","Também exclui pontos de ônibus instalados manualmente nas vias. As linhas que usam esses pontos serão afetadas."],
    allCity: ["全城","全城","Citywide","Ganze Stadt","Весь город","도시 전체","市全域","Cidade inteira"],
    thisMod: ["仅模组","僅模組","Mod only","Nur vom Mod verwaltete Linien","Только мод","모드만","Mod のみ","Só mod."],
    startGuide: ["先看看公交能服务哪些出行","先看看公車能服務哪些出行","See which journeys buses can serve","Sehen Sie, welche Fahrten mit Buslinien möglich wären.","Посмотрите, какие поездки могут обслуживать автобусы.","버스로 충족할 수 있는 통행 확인","バスで対応できる移動を確認","Veja quais viagens os ônibus podem servir."],
    welcomeB: ["计算预览，查看覆盖缺口","計算預覽，檢視涵蓋缺口","Preview the network and check gaps","Vorschau des Busnetzes berechnen und Versorgungslücken prüfen","Просмотр сети и проверка пробелов","노선망 미리보기를 계산하고 수요 미충족 구간 확인","路線網をプレビューし、バスで対応できない移動を確認","Visualize a rede e verifique as lacunas."],
    welcomeC: ["勾选线路，确认后再生成","勾選路線，確認後再生成","Select lines and confirm construction","Linien auswählen und das Erstellen bestätigen","Выберите линии и подтвердите строительство","노선을 선택하고 확정 후 생성","路線を選択し、確定後に作成","Selecione linhas e confirme construção."],
    draftHelp: ["改变推荐条数会更新名单。自定义可输入任意正整数。","改變推薦條數會更新名單。自定義可輸入任意正整數。","Changing the limit updates the list. Enter a positive number for a custom limit.","Ändern des Limits aktualisiert die Liste. Geben Sie eine positive Zahl für ein benutzerdefiniertes Limit ein.","Изменение лимита обновляет список. Введите положительное число для пользовательского лимита.","추천 노선 수를 바꾸면 목록이 갱신됩니다. 직접 지정할 때는 양의 정수를 입력하세요.","提案する路線数を変更すると一覧が更新されます。任意の数を指定する場合は正の整数を入力してください。","Alterar o limite atualiza a lista. Para um limite personalizado, insira um número inteiro positivo."],
    assetSearch: ["输入名称查找","輸入名稱查詢","Find by name","Nach Name suchen","Найти по имени","이름 찾기","名前から探す","Encontre pelo nome."],
    noAssetMatch: ["没有匹配的名称","沒有匹配的名稱","No matching names","Keine übereinstimmenden Namen","Никаких совпадающих имен","검색과 일치하는 이름이 없습니다","一致する名前はありません","Sem nomes iguais."],
    filterList: ["筛选候选线路","篩選候選路線","Filter routes","Routen","Фильтровать линии","후보 노선 필터링","フィルタールート","Filtrar rotas."],
    draftDistance: ["首站至最远站（第 {n} 站）","首站至最遠站（第 {n} 站）","First stop to the farthest stop (stop {n})","Von der ersten Haltestelle bis zur entferntesten (Halt {n})","От первой до самой дальней остановки (№ {n})","첫 정류장부터 가장 먼 정류장({n}번째)까지","最初のバス停から最も遠いバス停（{n}番目）まで","Do ponto inicial ao mais distante (parada {n})"],
    previewMissing: ["还没有预览。先选择规划偏好，再到地图页计算。","還沒有預覽。先選擇規劃偏好，再到地圖頁計算。","Choose preferences, then preview the plan on the map.","Legen Sie zuerst die Planungseinstellungen fest und berechnen Sie dann die Vorschau auf der Karte.","Выберите предпочтения, затем просмотрите план на карте.","아직 미리보기가 없습니다. 계획 설정을 선택한 뒤 지도에서 미리보기를 계산하세요.","設定を選択し、マップのプランをプレビューします。","Escolha preferências, e visualize o plano no mapa."],
    draftCount: ["已选 {count} 条待生成","已選 {count} 條待生成","{count} routes selected","{count} Routen ausgewählt","Выбрано линий для создания: {count}","생성할 노선 {count}개 선택됨","{count} 選択したルート","{count} rotas selecionadas"],
    routeLabels: ["线路编号","路線編號","Line numbers","Liniennummern","Номера линий","노선 번호","路線番号","Números das linhas"],
    goActions: ["调车和线路操作","調車和路線操作","Dispatch and actions","Fahrzeugzuteilung und Linienaktionen","Распределение автобусов и действия с линией","배차 및 노선 작업","配車と路線の操作","Gerenciar"],
    jumpBack: ["回到客流概览","回到客流概覽","Back to ridership","Zurück zum Fahrgastaufkommen","К пассажиропотоку","이용 현황으로 돌아가기","利用状況に戻る","Voltar à visão geral do fluxo de passageiros"],
    confirmRelease: ["确认交还，永久停止跟踪","確認交還遊戲，永久停止追蹤","Return to game control and permanently stop tracking","An Spiel übergeben und Beobachtung dauerhaft beenden","Вернуть игре и навсегда прекратить отслеживание","게임에 관리를 넘기고 추적 영구 종료","ゲームに管理を戻し、追跡を完全に終了","Devolver ao jogo e encerrar o acompanhamento de forma permanente"],
    confirmEdits: ["接受改动并继续管理","接受改動並繼續管理","Accept changes and resume","Änderungen übernehmen und Verwaltung fortsetzen","Принять изменения и возобновить","변경 사항을 승인하고 관리 재개","変更を承認して管理を再開","Aceite mudanças e retome."],
    unique: ["取消后少覆盖 {count} 趟","取消這條路線後，預計少涵蓋 {count} 趟直達旅次","{count} trips lost if removed","Ohne diese Linie entfallen {count} abgedeckte Fahrten","Без этой линии охват уменьшится на {count} поездок","이 노선을 빼면 지원하지 못하는 통행 {count}건","この路線を外すと対応できなくなる移動 {count} 件","{count} viagens perderiam cobertura sem esta linha"],
    settingStopSpacingMeters: ["基准站距为 {v}。客流密集处可加密，低需求路段可拉开。","基準站距為 {v}。客流密集處可加密，低需求路段可拉開。","Base spacing is {v}. Stops can be closer where demand is high and farther apart where it is low.","Der Grundabstand beträgt {v}. Bei hoher Nachfrage können die Haltestellen näher beieinander liegen, bei geringer Nachfrage weiter auseinander.","Базовое расстояние между остановками — {v}. При высоком спросе остановки могут быть ближе друг к другу, при низком — дальше.","기본 정류장 간격은 {v}입니다. 수요가 많으면 좁아지고 적으면 넓어질 수 있습니다.","バス停の基準間隔は{v}です。需要が多い場所では間隔を狭め、少ない場所では広げることがあります。","A distância base entre pontos é de {v}. Pode ser menor onde a demanda é alta e maior onde é baixa."],
    uniformStops: ["统一站距", "均勻站距", "Uniform", "Gleichmäßig", "Равномерно", "일정하게", "均等", "Uniforme"],
    variableStops: ["随需求调整", "依需求調整", "By demand", "Nach Bedarf", "По спросу", "수요에 따라", "需要に応じる", "Conforme a demanda"],
    widerStops: ["拉大站距", "拉大站距", "Wider gaps", "Größere Abstände", "Реже", "넓게", "広め", "Maior espaçamento"],
    settingSpacingSpread: ["需求越低，站距可拉得越大。统一站距时不随需求调整。", "需求越低，站距可拉得越大。均勻站距不隨需求調整。", "Allow longer gaps where demand is low. Uniform spacing ignores demand.", "Bei geringer Nachfrage sind größere Abstände möglich. Gleichmäßige Abstände bleiben unabhängig von der Nachfrage.", "При низком спросе расстояния могут быть больше. При равномерной схеме спрос не влияет на расстояние.", "수요가 적으면 정류장 간격을 늘립니다. 일정한 간격은 수요에 영향을 받지 않습니다.", "需要が少ない区間では停留所の間隔を広げられます。均等の場合は需要によって変わりません。", "Aumenta a distância onde a demanda é baixa. O espaçamento uniforme independe da demanda."],
    settingStopReachMeters: ["上车前和下车后分别按 {v} 的步行上限估算可达性。","上車前和下車後分別按 {v} 的步行上限估算可達性。","Coverage uses a walking limit of {v} at each end of a trip.","Für die Abdeckung zählen Fußwege von bis zu {v} pro Weg zur Einstiegs- und von der Ausstiegshaltestelle.","Охват использует предел ходьбы {v} в каждом конце поездки.","출발지에서 승차 정류장까지, 하차 정류장에서 목적지까지 각각 최대 {v}를 걸을 수 있는 통행만 포함합니다.","出発地から乗車する停留所までと、降車した停留所から目的地まで、それぞれ徒歩 {v} 以内の移動を対象にします。","A cobertura admite, em cada ponta do trajeto, uma caminhada de até {v} entre o ponto de ônibus e a origem ou o destino."],
    settingTransferWalkMeters: ["换乘步行上限为 {v}，同时受上面的到站步行上限限制。","轉乘步行上限為 {v}，同時受到站步行上限限制。","The transfer walking limit is {v}, capped by the walking limit to stops.","Beim Umstieg sind bis zu {v} Fußweg möglich. Der Grenzwert für den Weg zur Haltestelle gilt auch hier.","При пересадке можно пройти до {v}, но не больше установленного предела ходьбы до остановки.","환승 도보 거리는 최대 {v}이며 위에서 정한 정류장까지의 도보 거리도 넘을 수 없습니다.","乗り継ぎの徒歩距離は最長{v}です。上で指定したバス停までの徒歩距離も超えられません。","A caminhada na baldeação pode chegar a {v}, sem ultrapassar o limite de caminhada até o ponto de ônibus."],
    settingTransferSnapMeters: ["同方向的站台相距不超过 {v} 时可共用，选 0 米关闭。","同方向站台在 {v} 內可共用，選 0 公尺關閉。","Stops in the same direction can be shared within {v}. Choose 0 m to disable.","Gleiche Richtung und höchstens {v} Abstand erlauben gemeinsame Haltestellen. Bei 0 m deaktiviert.","Остановки одного направления на расстоянии не более {v} могут использоваться совместно. Выберите 0 м для отключения.","같은 방향의 정류장을 {v} 이내에서 공유할 수 있습니다. 0 m를 선택하면 꺼집니다.","同方向の停留所は {v} 以内なら共用できます。0 m で無効になります。","Paradas no mesmo sentido podem ser compartilhadas até {v}. Selecione 0 m para desativar."],
    settingMaxRouteOverlap: ["两条线共用的路段，最多占短线的 {pct}%。快线可以与普通干线并行。","兩條線共用的路段，最多佔短線的 {pct}%。快線可以與普通幹線並行。","Shared streets can cover up to {pct}% of the shorter line. Express routes may run alongside ordinary trunk routes.","Gemeinsame Abschnitte dürfen höchstens {pct} % der kürzeren Linie ausmachen. Expresslinien können parallel zu regulären Hauptlinien verlaufen.","Общие участки могут составлять до {pct}% длины более короткой линии. Экспрессы могут идти параллельно обычным магистральным линиям.","공유 도로 구간은 더 짧은 노선 길이의 {pct}%까지 허용됩니다. 급행 노선은 일반 간선과 나란히 운행할 수 있습니다.","共用区間は短い方の路線の{pct}%までです。急行路線は通常の幹線と並行して運行できます。","Os trechos em comum podem somar até {pct}% da linha mais curta. Linhas expressas podem circular em paralelo às linhas troncais comuns."],
    settingMaxDetourRatio: ["例如开车最短路线是 1 公里，公交最多可绕到约 {distance} 公里。","例如開車最短路線是 1 公里，公車最多可繞到約 {distance} 公里。","For a 1 km drive, allow about {distance} km by bus.","Ist der kürzeste Fahrweg 1 km lang, darf der Busweg bis zu etwa {distance} km lang sein.","Если кратчайший путь на машине составляет 1 км, автобус может проехать до {distance} км.","자동차 최단 경로가 1km라면 버스 경로는 최대 약 {distance}km까지 허용됩니다.","車の最短経路が1kmの場合、バスの経路は最長で約{distance}kmまで許容されます。","Se o trajeto mais curto de carro tiver 1 km, o ônibus poderá percorrer até cerca de {distance} km."],
    settingTargetWaitFactor: ["希望平均等车时长不超过游戏默认发车间隔的 {pct}%。实际等候还受路况和派车影响。","希望平均等車時長不超過遊戲預設發車間隔的 {pct}%。實際等候還受路況和派車影響。","Aim to wait no more than {pct}% of the default bus interval. Dispatch and traffic affect actual waits.","Die durchschnittliche Wartezeit soll höchstens {pct} % des normalen Abfahrtintervalls betragen. Sie hängt auch vom Fahrzeugeinsatz und vom Verkehr ab.","Цель — ожидание не дольше {pct}% обычного интервала между автобусами. Реальное время зависит от выпуска машин и дорожного движения.","평균 대기 시간을 게임 기본 배차 간격의 {pct}% 이하로 맞추는 것이 목표입니다. 실제 대기 시간은 배차와 교통 상황에 따라 달라집니다.","待ち時間の目標を標準運行間隔の {pct}% 以内に設定します。実際の待ち時間は配車と交通状況によります。","A meta é que a espera média não ultrapasse {pct}% do intervalo padrão entre partidas do jogo. O tempo real depende da distribuição de ônibus e do trânsito."],
    settingObservedShare: ["越高越优先满足已记录的出行。样本不足时，会用通勤和上学估算补足。", "越高越優先滿足已記錄的出行。樣本不足時，會用通勤與上學估算補足。", "Higher values favor recorded trips. Work and school estimates fill gaps when samples are scarce.", "Höhere Werte bevorzugen erfasste Fahrten. Bei wenigen Daten ergänzen geschätzte Arbeits- und Schulwege die Planung.", "Чем выше доля, тем важнее реальные поездки. При нехватке данных учитываются расчётные поездки на работу и учёбу.", "값이 높을수록 기록된 이동을 우선합니다. 표본이 부족하면 통근 및 통학 추정치로 보완합니다.", "高いほど記録済みの移動を優先します。データ不足は通勤・通学の推定で補います。", "Valores maiores priorizam viagens registradas. Estimativas de viagens ao trabalho e à escola suprem a falta de dados."],
    settingJobWeight: ["提高后，更优先连接住宅和工作地点。这里只影响估算的通勤。","提高後會優先連接住宅與工作地點，只影響推估的通勤出行。","Raise this to favor estimated trips between homes and jobs.","Ein höherer Wert priorisiert geschätzte Arbeitswege zwischen Wohnorten und Arbeitsplätzen.","Поднимите это в пользу предполагаемых поездок между домами и рабочими местами.","높이면 주거지와 직장 사이의 추정 통행을 더 중요하게 반영합니다.","高くすると、住居と職場の間で見込まれる移動を重視します。","Aumente este valor para priorizar as viagens estimadas entre residências e locais de trabalho."],
    settingSchoolWeight: ["提高后，更优先连接住宅和学校。这里只影响估算的上学出行。","提高後會優先連接住宅與學校，只影響推估的上學出行。","Raise this to favor estimated trips between homes and schools.","Ein höherer Wert priorisiert geschätzte Schulwege zwischen Wohnorten und Schulen.","Поднимите это в пользу предполагаемых поездок между домами и школами.","높이면 주거지와 학교 사이의 추정 통행을 더 중요하게 반영합니다.","高くすると、住居と学校の間で見込まれる移動を重視します。","Aumente este valor para priorizar as viagens estimadas entre residências e escolas."],
    settingMaxBackboneLines: ["每次搜索先考虑 {v} 条连接主要客流的干线。继续查找可以得到更多候选。","每次搜尋先考慮 {v} 條連線主要客流的幹線。繼續查詢可以得到更多候選。","Consider {v} main lines per search. Search again to find more candidates.","Pro Suche {v} Hauptlinien prüfen. Erneut suchen, um weitere Vorschläge zu finden.","Рассматривать {v} магистральных линий за один поиск. Повторите поиск, чтобы найти больше вариантов.","검색 한 번에 간선 {v}개를 검토합니다. 더 많은 후보를 보려면 다시 검색하세요.","1 回の探索で幹線を {v} 本検討します。候補を増やすには再度探索してください。","Considere {v} linhas troncais por busca. Busque novamente para encontrar mais candidatas."],
    settingMaxFeederLines: ["每批最多补充 {v} 条接送附近乘客到干线的支线。设为 0 关闭。","每批最多補充 {v} 條接送附近乘客到幹線的支線。設為 0 關閉。","Add up to {v} feeder routes to trunk stops per batch. Zero disables them.","Je Suchlauf höchstens {v} Zubringerlinien zu den Haltestellen der Hauptlinien ergänzen. 0 deaktiviert Zubringer.","Добавлять до {v} подвозящих линий к остановкам магистралей за один поиск. При 0 они отключены.","한 번에 지선을 최대 {v}개 추가해 간선 정류장에 연결합니다. 0이면 지선을 만들지 않습니다.","探索 1 回につき、幹線の停留所につながる支線を最大 {v} 本追加します。0 にすると追加しません。","Adicione até {v} linhas alimentadoras ligadas às paradas troncais por busca. Use 0 para desativar."],
    settingMaxExpressLines: ["每批最多考虑 {v} 条少停站的快线，适合长途客流。设为 0 关闭。","每批最多考慮 {v} 條少停站的快線，適合長途客流。設為 0 關閉。","Consider up to {v} limited-stop lines per batch. Zero disables them.","Pro Suchlauf höchstens {v} Expresslinien mit weniger Halten prüfen. Bei 0 werden keine geprüft.","Рассматривать до {v} экспресс-линий за один поиск. Значение 0 исключает экспрессы.","한 번에 일부 정류장을 건너뛰는 급행을 최대 {v}개 검토합니다. 0이면 급행을 검토하지 않습니다.","検索ごとに、停車する停留所を絞った急行を最大 {v} 本検討します。0 にすると急行は候補に入りません。","Considere até {v} linhas expressas por busca. Use 0 para não considerar expressas."],
    settingMinStopsPerLine: ["往返两侧合起来至少停 {v} 次。提高后，短线更难入选。","往返兩側合起來至少停 {v} 次。提高後，短線更難入選。","At least {v} stops across both directions. Raising it excludes shorter lines.","Mindestens {v} Halte in beiden Richtungen zusammen. Ein höherer Wert schließt kürzere Linien aus.","Не менее {v} остановок в обоих направлениях суммарно. Увеличение значения исключает короткие линии.","왕복을 합쳐 최소 {v}번 정차합니다. 값을 높이면 정차 횟수가 적은 노선은 제외됩니다.","往復合わせて最低 {v} 回停車します。値を上げると停車回数の少ない路線が除外されます。","Pelo menos {v} paradas somando os dois sentidos. Um valor maior exclui as linhas mais curtas."],
    settingMaxStopsPerLine: ["往返合计最多停 {v} 次。提高后，允许同一条线经过更多站。","往返合計最多停 {v} 次。提高後，允許同一條線經過更多站。","Allow at most {v} stops across both directions.","In beiden Richtungen zusammen sind höchstens {v} Halte erlaubt.","Не более {v} остановок суммарно в обоих направлениях.","왕복을 합쳐 한 노선에서 최대 {v}번 정차할 수 있습니다.","停車回数は往復合わせて最大 {v} 回です。","Permite até {v} paradas somando os dois sentidos."],
    settingTimeOfDayFleet: ["开启后分别计算白天和夜间要用多少车。实际调车方式在“自动化”里选。","開啟後分別計算白天和夜間要用多少車。實際調車方式在“自動化”裡選。","Plan bus counts separately for day and night. Choose how to dispatch in Automation.","Fahrzeugzahlen für Tag und Nacht getrennt planen. Die Art der Zuteilung unter „Automatik“ wählen.","Планируйте число автобусов отдельно на день и ночь. Режим распределения выбирается в разделе «Автоматика».","주간과 야간에 사용할 차량 수를 따로 계획합니다. 배차 방식은 자동화에서 선택하세요.","昼間と夜間の車両数を別々に計画します。配車方式は「自動化」で選びます。","Planeje separadamente a quantidade de ônibus de dia e de noite. Escolha o modo em Automação."],
    fleetTool: ["查看运营","檢視營運","Service","Betrieb","Эксплуатация","운영","運行","Operação"],
    diagnostics: ["线路管理","路線管理","Line operations","Linienverwaltung","Управление линиями","노선 관리","路線診断","Gerenciamento de linhas"],
    manageLine: ["查看原因和调车方式","檢視原因和調車方式","Details and dispatch","Details und Fahrzeugzuteilung","Сведения и распределение автобусов","상세 정보 및 배차","詳細と配車","Detalhes e frota"],
    showQueue: ["有人排队","有人排隊","Waiting","Mit Wartenden","Есть ожидающие","대기 승객 있음","待ち客あり","Com fila"],
    lineNumber: ["{n} 路","{n} 路","Line {n}","Linie {n}","Линия {n}","{n}번 노선","{n}番線","Linha {n}"],
    findLine: ["输入线路编号","輸入路線編號","Find a line number","Liniennummer eingeben","Введите номер линии","노선 번호 입력","路線番号を入力","Digite o número da linha"],
    prioritySort: ["优先看故障","優先看故障","Faults first","Störungen zuerst","Сначала сбои","문제 노선 우선","異常のある路線を優先","Falhas primeiro"],
    queueSort: ["候车人数最多","候車人數最多","Most waiting","Meiste Wartende zuerst","Сначала самые длинные очереди","대기 승객 많은 순","待ち客が多い順","Mais pessoas na fila"],
    issuesCount: ["{n} 条需关注","{n} 條需關注","{n} need attention","Zu prüfen · {n} Linien","Требуют внимания · {n}","확인 필요 {n}개 노선","要確認 {n}路線","Linhas que exigem atenção · {n}"],
    boardCount: ["车上乘客","車上乘客","On board","Fahrgäste im Bus","В автобусах","탑승객","乗車中","A bordo"],
    stationQueue: ["站内候车","站內候車","Waiting","An Haltestellen wartend","На остановках","정류장 대기 승객","停留所で待機中","Na fila"],
    actualFleet: ["实际车辆","實際車輛","Assigned buses","Busse im Einsatz","Автобусы на линии","운행 차량","運行中のバス","Ônibus em circulação"],
    avgTime: ["平均已等候","平均已等候","Average time waiting","Bisherige Wartezeit im Schnitt","Среднее время ожидания","평균 대기 시간","平均待ち時間","Espera média até agora"],
    minuteUnit: ["游戏分钟","遊戲分鐘","game min","Spielminuten","игр. мин","게임 내 분","ゲーム内分","min de jogo"],
    vehicleUnit: ["辆","輛","buses","Busse","автобусов","대","台","ônibus"],
    personUnit: ["人","人","riders","Fahrgäste","пассажиров","명","人","passageiros"],
    queueState: ["持续排队","持續排隊","Persistent queues","Dauerhafte Warteschlangen","Постоянные очереди","지속적인 대기열","待ち客がたまっています","Filas persistentes"],
    inService: ["正常运营","正常營運","In service","In Betrieb","В эксплуатации","운행 중","運行中","Em operação"],
    statusReady: ["已有车辆","已有車輛","Vehicles assigned","Fahrzeuge zugewiesen","Назначенные транспортные средства","차량 할당","割り当てられた車","Veículos designados."],
    noVehicle: ["尚未发车","尚未發車","No buses assigned","Kein Bus zugewiesen","Автобус не назначен","차량 미배정","車両未割当","Nenhum ônibus atribuído"],
    pathBroken: ["线路中断","路線中斷","Broken route","Unterbrochen","Прервано","중단됨","途絶","Interrompida"],
    missingAccess: ["检查乘客能否上车","檢查乘客能否上車","Check boarding access","Zugang prüfen","Проверить доступ пассажиров к посадке","승차 접근 가능 여부 확인","徒歩接続を確認","Verificar acesso"],
    capacityHold: ["等待车位","等待車位","Waiting for capacity","Wartet auf Depotkapazität","Нет мест в парке","차고지 대기","車庫の空き待ち","Aguarda vaga"],
    capacityHoldTip: ["线路已保留。车场有空余运力后自动恢复发车。","已保留路線。車庫有空餘運力後自動恢復發車。","This line is kept and will resume when depot capacity is available.","Die Linie bleibt erhalten und fährt bei freier Depotkapazität wieder.","Маршрут сохранён и возобновит работу, когда в парке появятся места.","노선을 유지하며 차고지에 여유가 생기면 자동으로 운행을 재개합니다.","路線は維持され、車庫に空きができると自動で運行を再開します。","A linha foi mantida e voltará a operar quando houver vagas na garagem."],
    capacityCount: ["{n} 条线路等待车位，运力恢复后自动发车。","{n} 條路線等待車位，運力恢復後自動發車。","{n} lines will resume as depot slots open up.","Bei freier Depotkapazität fahren {n} wartende Linien wieder.","Ожидают места в парке {n} маршрутов. Они возобновят работу автоматически.","차고지에 자리가 생기면 대기 중인 {n}개 노선이 자동으로 운행을 재개합니다.","車庫の空きに応じて待機中の{n}路線が自動で運行を再開します。","{n} linhas voltarão a operar quando houver vagas na garagem."],
    capacityPreview: ["当前可分配 {slots} 辆，预计 {n} 条线路需等待车位。","目前可分配 {slots} 輛，預計 {n} 條路線需等待車位。","{slots} buses available now. About {n} lines may wait for capacity.","Aktuell sind {slots} Busse verfügbar. Voraussichtlich warten {n} Linien.","Доступно автобусов — {slots}. Маршрутов в ожидании — около {n}.","현재 {slots}대 배차 가능, {n}개 노선 대기 예상.","現在の配車可能数は{slots}台です。約{n}路線が待機する見込みです。","Há {slots} ônibus disponíveis. Cerca de {n} linhas podem ter que esperar."],
    offDuty: ["当前时段停运","當前時段停運","Off duty","Außer Betrieb","Сейчас не работает","운행 중지","運休中","Fora de operação"],
    routing: ["游戏正在寻路","遊戲正在尋路","Routing","Fahrweg wird berechnet","Расчёт маршрута","운행 경로 계산 중","経路探索中","Calculando trajetos"],
    sustainedQueue: ["持续排队","持續排隊","Persistent queues","Dauerhafte Warteschlangen","Постоянные очереди","지속적인 대기열","待ち客がたまっています","Filas persistentes"],
    noPassengers: ["连续多次空车","持續無乘客","Repeatedly empty","Mehrfach ohne Fahrgäste","Несколько проверок без пассажиров","여러 차례 승객 없음","複数回連続で乗客なし","Várias verificações sem passageiros"],
    inaccessible: ["乘客接入异常","接入異常","Boarding problem","Zugang für Fahrgäste gestört","Проблема с доступом пассажиров","승객 접근 문제","乗客のアクセスに問題あり","Problema de acesso dos passageiros"],
    outcome: ["当前情况","當前情況","What’s happening","Aktueller Zustand","Текущее состояние","현재 상태","現在の状況","Situação atual"],
    currentPlan: ["计划 {base} 辆 · 当前目标 {target} 辆","原先計畫配車 {base} 輛，目前的配車目標為 {target} 輛。","Originally planned for {base} buses. Latest dispatch target is {target}.","Ursprünglich {base} Busse geplant. Aktuelles Zuteilungsziel: {target}.","Изначально запланировано автобусов: {base}. Текущая цель: {target}.","기존 계획 {base}대 · 현재 배차 목표 {target}대","当初の計画 {base} 台 · 現在の配車目標 {target} 台","Plano original de {base} ônibus. Meta atual de {target}."],
    baseOnly: ["本时段原计划 {base} 辆。","這個時段原先計畫配車 {base} 輛。","Originally planned for {base} buses this period.","Für diesen Zeitraum waren {base} Busse vorgesehen.","Изначально на этот период запланировано автобусов: {base}.","이 시간대의 원래 계획은 {base}대입니다.","この時間帯は当初{base}台の予定でした。","Ônibus previstos inicialmente para este período: {base}."],
    underFleet: ["实际还差 {gap} 辆。可检查车库有没有空车、车辆能否驶入线路。","實際還差 {gap} 輛。可檢查車庫有沒有空車、車輛能否駛入路線。","{gap} buses below target. Check depot availability and road access.","Fehlende Busse: {gap}. Prüfen Sie, ob im Depot Busse frei sind und die Linie erreichen können.","Не хватает автобусов: {gap}. Проверьте, есть ли свободные автобусы в парке и могут ли они выехать на линию.","{gap}대가 부족합니다. 차고지에 남는 버스가 있는지, 노선까지 갈 수 있는지 확인하세요.","あと{gap}台必要です。車庫に空き車両があるか、路線まで走行できるかを確認してください。","Faltam {gap} ônibus. Confira se há ônibus disponíveis na garagem e se conseguem chegar à linha."],
    enoughFleet: ["已达到调度目标。若仍在排队，查看堵车或车辆扎堆情况。","已達到排程目標。若仍在排隊，檢視堵車或車輛扎堆情況。","Target met. Check traffic and bus bunching if queues persist.","Ziel erreicht. Bleiben die Warteschlangen bestehen, prüfen Sie, ob es Staus gibt oder Busse dicht hintereinander fahren.","Цель достигнута. Если очереди сохраняются, проверьте, нет ли пробок и не идут ли автобусы один за другим.","목표 대수에 도달했습니다. 대기 줄이 계속되면 교통 체증이나 버스 몰림이 있는지 확인하세요.","目標台数に達しています。待ち客が減らない場合は、渋滞やバスの集中を確認してください。","Meta atingida. Se ainda houver filas, confira se há congestionamentos ou ônibus circulando juntos."],
    sustainedQueueTip: ["连续多次观察到排队或等候过久。","連續多次觀察到排隊或等候過久。","Several checks found crowds or long waits.","Bei mehreren Prüfungen gab es Warteschlangen oder lange Wartezeiten.","При нескольких проверках отмечены очереди или долгое ожидание.","여러 차례 대기 줄이나 긴 대기 시간이 관측되었습니다.","複数回の確認で行列や長い待ち時間が見られました。","Várias verificações registraram filas ou espera prolongada."],
    queueAuto: ["排队触发了加车目标，模组会尝试缩短发车间隔。","排隊觸發了加車目標，模組會嘗試縮短發車間隔。","Queue-based dispatch aims to shorten the gap between buses.","Die Warteschlangen haben die Zielzahl der Busse erhöht. Der Mod versucht, das Abfahrtintervall zu verkürzen.","Очереди вызвали повышение целевого числа автобусов. Мод пытается сократить интервал движения.","대기열로 인해 증차 목표가 설정되었습니다. 모드가 배차 간격을 줄이려고 시도합니다.","待ち客が増えると運行間隔を短くするよう調整します。","Quando as filas crescem, o mod procura reduzir o intervalo entre ônibus."],
    noPassengersTip: ["多次检查时车上和站内都没人。先看线路经过的住宅与目的地，再查站点是否方便步行到达。","多次檢查時車上和站內都沒人。先看路線經過的住宅與目的地，再查站點是否方便步行到達。","Recent checks found no riders or queues. Check origins, destinations and walking access.","Bei den letzten Prüfungen gab es weder Fahrgäste noch Wartende. Prüfen Sie Startorte, Ziele und Fußwege.","При последних проверках не было пассажиров и очередей. Проверьте отправления, назначения и подходы к остановкам.","최근 확인에서 승객이나 대기 인원이 없었습니다. 출발지, 목적지, 도보 접근을 확인하세요.","最近の確認では乗客も待ち客もいません。出発地・目的地と徒歩経路を確認してください。","As últimas verificações não encontraram passageiros nem filas. Confira origens, destinos e acesso a pé."],
    noVehicleTip: ["线路处于运营时段。检查公交车库是否有车，以及车辆能否开到这条线。","路線處於營運時段。檢查公車庫是否有車，以及車輛能否開到這條線。","Service is scheduled. Check depot capacity and a drivable path to the line.","Der Service ist geplant. Überprüfen Sie die Depotkapazität und einen anfahrbaren Pfad zur Linie.","Линия должна работать в это время. Проверьте наличие автобусов в автобусном парке и возможность их проезда к линии.","운행이 예정되어 있습니다. 차고지에 여유 차량이 있는지, 차량이 노선까지 갈 수 있는지 확인하세요.","路線は現在運行時間内です。バス車庫に空き車両があるか、車庫からこの路線まで走行できる経路があるか確認してください。","A linha está no horário de operação. Confira se há ônibus disponíveis na garagem e um trajeto transitável até a linha."],
    pathBrokenTip: ["部分站点之间无法通行。可前往现场查看道路，补回被拆掉的站，再重算路径。","部分站點之間無法通行。可前往現場檢視道路，補回被拆掉的站，再重算路徑。","Inspect roads between stops. Restore missing stops before retrying.","Prüfen Sie die Straßen zwischen den Haltestellen. Stellen Sie fehlende Haltestellen wieder her, bevor Sie den Fahrweg erneut berechnen.","Проверьте дороги между остановками. Восстановите недостающие остановки и затем пересчитайте путь.","일부 정류장 간 운행 경로가 끊겼습니다. 현장의 도로를 확인하고 사라진 정류장을 복구한 뒤 경로를 다시 계산하세요.","停留所間の道路を確認してください。停留所がなくなっている場合は復旧してから経路を再計算します。","Alguns pontos não têm conexão transitável entre si. Inspecione as vias no local, reinstale os pontos que faltam e recalcule os trajetos."],
    missingAccessTip: ["检查站台、步行通道和站间连接。可前往现场查看，或让游戏重新寻路。","檢查公車站、人行通道和站點之間的連接。可前往現場查看，或重新計算路徑。","Check platforms, walking access and connections between stops. Inspect the area or retry routing.","Prüfen Sie Haltestellen, Fußwege und Verbindungen zwischen den Halten. Sehen Sie sich die Umgebung an oder berechnen Sie die Verbindung erneut.","Проверьте остановки, пеший доступ и связи между ними. Осмотрите участок или пересчитайте маршрут.","정류장, 도보 접근, 정류장 간 연결을 확인하세요. 주변을 살펴보거나 경로를 다시 계산하세요.","停留所、徒歩でのアクセス、停留所間の接続を確認してください。周辺を調べるか経路を引き直せます。","Verifique os pontos, o acesso a pé e as conexões entre as paradas. Inspecione a área ou recalcule o trajeto."],
    offDutyTip: ["查看游戏里的线路开关和昼夜运营时间。","檢視遊戲裡的路線開關和晝夜營運時間。","Check the line switch and service hours in the game.","Prüfen Sie im Spiel, ob die Linie aktiv ist und zu diesen Zeiten fährt.","Проверьте переключатель линий и часы обслуживания в игре.","게임에서 운행 여부와 운행 시간을 확인하세요.","ゲーム内のラインスイッチとサービス時間を確認してください。","Confira se a linha está ativada e seus horários diurno e noturno no jogo."],
    routingTip: ["等游戏完成寻路后再检查这条线。","等遊戲完成尋路後再檢查這條線。","Wait for the game to finish calculating paths.","Warten Sie, bis das Spiel die Fahrwege fertig berechnet hat.","Дождитесь, пока игра завершит вычисление путей.","계산 경로를 완료하기 위해 게임을 기다립니다.","ゲームがパスを計算するのを待ちます。","Espere o jogo terminar de calcular os caminhos."],
    accessBrief: ["{access}/{stops} 站连接步行通道 · {boarding} 辆正在上客","{access}/{stops} 站連線步行通道 · {boarding} 輛正在上客","Walking links at {access}/{stops} stops · {boarding} buses boarding","Fußweganbindung an {access}/{stops} Haltestellen · Einstieg an {boarding} Bussen","Пеший доступ к {access}/{stops} остановкам · Автобусов, в которые сейчас садятся пассажиры: {boarding}","정류장 {access}/{stops}곳에 보행로 연결 · 승객 승차 중인 버스 {boarding}대","徒歩経路に接続 {access}/{stops} か所 · 乗降扱い中のバス {boarding} 台","Acesso a pé em {access}/{stops} pontos · {boarding} ônibus recebendo passageiros"],
    levelHint: ["最近 {samples} 次检查，最高 {peakWaiting} 人候车","最近 {samples} 次檢查，最高 {peakWaiting} 人候車","Last {samples} checks · peak queue {peakWaiting}","Letzte {samples} Prüfungen · maximal {peakWaiting} wartende Fahrgäste","Последние проверки {samples} · пиковая очередь {peakWaiting}","최근 점검 {samples}회 · 최대 대기 승객 {peakWaiting}명","直近 {samples} 回の確認・最大待ち客数 {peakWaiting} 人","Últimas {samples} verificações · máximo de {peakWaiting} pessoas esperando"],
    lineActions: ["线路操作","路線操作","Line actions","Linienaktionen","Действия с линией","노선 작업","路線の操作","Ações da linha"],
    locate: ["前往线路位置","定位","Show in city","In der Stadt zeigen","Показать в городе","도시에서 보기","街の地図で表示","Mostrar na cidade"],
    locateNote: ["关闭面板，把镜头移到异常路段或首站附近。","關閉面板，把鏡頭移到異常路段或首站附近。","Close the planner and center on the fault or first stop.","Schließt das Fenster und bewegt die Kamera zur Störung oder zur ersten Haltestelle.","Панель закроется, камера переместится к проблемному участку или первой остановке.","창을 닫고 문제 구간 또는 첫 정류장 부근으로 카메라를 이동합니다.","パネルを閉じ、問題のある区間または最初のバス停付近にカメラを移動します。","Fecha o painel e move a câmera até o trecho com problema ou o primeiro ponto."],
    lock: ["保护这条线","鎖定","Protect line","Linie schützen","Защитить линию","노선 보호","この路線を保護","Proteger linha"],
    lockNote: ["保留客流监测，暂停模组调车、修复和普通替换。","保留客流監測，暫停模組調車、修復和普通替換。","Keep monitoring. Pause dispatch, repairs and regular replacement.","Beobachtung fortsetzen. Automatische Zuteilung, Reparaturen und regulären Ersatz für diese Linie pausieren.","Наблюдение продолжится. Автоматическое назначение автобусов, ремонт и обычная замена линии приостанавливаются.","이용 기록은 계속 수집합니다. 이 노선의 자동 배차, 복구 및 일반 교체는 일시 정지합니다.","運行状況の記録は続けます。この路線の自動配車、修復、通常の置き換えは一時停止します。","O monitoramento continua. O ajuste automático de frota, os reparos e a substituição regular desta linha são suspensos."],
    unlock: ["解除线路保护","解除鎖定","Remove protection","Linienschutz aufheben","Снять защиту линии","노선 보호 해제","路線の保護を解除","Remover proteção da linha"],
    unlockNote: ["允许模组按当前设置管理这条线。","允許模組按當前設定管理這條線。","Allow the current management settings to apply.","Die Mod darf diese Linie nach den aktuellen Einstellungen verwalten.","Разрешить моду управлять линией с учётом текущих настроек.","현재 설정에 따라 모드가 이 노선을 관리하도록 허용합니다.","現在の設定に従ってMODがこの路線を管理できるようにします。","Permite que o mod gerencie esta linha com as configurações atuais."],
    repair: ["重算站间路径","重新計算站間路徑","Retry routing","Fahrweg neu berechnen","Пересчитать маршрут","경로 다시 계산","経路を再計算","Recalcular trajeto"],
    repairNote: ["请求游戏刷新行车和乘客路径，保留原站序。","請求遊戲重新整理行車和乘客路徑，保留原站序。","Refresh driving and boarding paths. Keep the stop order.","Fahr- und Einstiegswege neu berechnen. Die Reihenfolge der Haltestellen bleibt erhalten.","Пересчитать путь автобуса и подход к посадке. Порядок остановок сохраняется.","운행 경로와 승차 접근 경로를 다시 계산합니다. 정차 순서는 유지합니다.","運行経路と乗車までの経路を引き直します。停車順は維持します。","Recalcula o trajeto e o acesso ao embarque. A ordem das paradas é mantida."],
    transfer: ["交还游戏管理","交還遊戲管理","Return control to the game","Verwaltung an das Spiel zurückgeben","Вернуть управление игре","게임에 관리 권한 반환","ゲームの管理に戻す","Devolver o controle ao jogo"],
    releaseHelp: ["永久停止模组跟踪和调度，已有线路继续运行。此操作无法撤回。","永久停止追蹤和自動配車。路線會繼續營運。這項操作無法復原。","Permanently stop tracking and dispatch. The line stays in service. This cannot be undone.","Beobachtung und automatische Fahrzeugzuteilung dauerhaft beenden. Die Linie bleibt in Betrieb. Das lässt sich nicht rückgängig machen.","Наблюдение и автоматическое назначение автобусов прекращаются навсегда. Линия продолжит работу. Это действие необратимо.","이 노선의 데이터 수집과 자동 배차를 영구적으로 중단합니다. 노선 운행은 계속되며, 이 작업은 되돌릴 수 없습니다.","この路線の記録と自動配車を完全に終了します。路線の運行は続きます。この操作は取り消せません。","Encerra permanentemente o monitoramento e o ajuste automático da frota. A linha continua em operação. Essa ação não pode ser desfeita."],
    editExplain: ["把当前名称和站序作为新的保护基准，保留主动设置的锁定。","確認後，路線會使用目前的名稱及停靠順序繼續管理。手動鎖定仍有效。","Use the current name and stops as the new reference. Explicit locks stay.","Den aktuellen Namen und die aktuelle Haltestellenfolge als neue Referenz übernehmen. Ausdrücklich gesetzter Linienschutz bleibt bestehen.","Использовать текущее название и порядок остановок как новую основу для защиты. Явно установленные блокировки сохраняются.","현재 이름과 정차 순서를 기준으로 사용합니다. 직접 설정한 잠금은 유지됩니다.","現在の路線名と停車順を管理の新しい基準として採用します。手動で設定した保護は維持されます。","Usa o nome atual e a ordem dos pontos como nova referência de proteção. O bloqueio definido expressamente pelo jogador é mantido."],
    fleetMode: ["选择怎样调车","選擇配車方式","Choose how to dispatch buses","Fahrzeugzuteilung auswählen","Выбрать режим распределения автобусов","배차 방식 선택","配車方式を選ぶ","Escolher como distribuir os ônibus"],
    inherit: ["沿用全城设置","沿用全市設定","Follow city","Stadtweite Einstellungen verwenden","Использовать городские настройки","도시 전체 설정 따르기","市全体の設定に従う","Usar configurações da cidade"],
    inheritNote: ["以后更改全城设置，这条线也会跟着变。","以後更改全城設定，這條線也會跟著變。","Changes to city settings will apply here.","Änderungen an den stadtweiten Einstellungen gelten künftig auch für diese Linie.","Изменения в настройках города будут применяться здесь.","도시 설정 변경은 여기에 적용됩니다.","以後、市全体の配車設定を変更すると、この路線にも適用されます。","Mudanças nas configurações da cidade serão aplicadas aqui."],
    manual: ["由游戏或手动设置","遊戲調度或手動配車","Game or manual control","Spiel oder manuelle Steuerung","Игра или ручное управление","게임 또는 수동 제어","ゲームまたは手動制御","Jogo ou controle manual."],
    manualNote: ["模组不改配车。可在单条线手动设车辆数。","由遊戲負責配車。也可在「配車與票價」指定固定車輛數。","The mod leaves dispatch to the game. You can set a fixed fleet per line.","Das Spiel übernimmt die Fahrzeugzuteilung. Sie können für jede Linie eine feste Zahl vorgeben.","Автобусы назначает игра. Для каждой линии можно задать фиксированное число.","배차는 게임에서 처리합니다. 노선별로 고정 차량 수를 직접 설정할 수 있습니다.","配車はゲーム側が行います。路線ごとに固定台数を指定できます。","O jogo distribui os ônibus. Você pode definir uma quantidade fixa por linha."],
    baseFleet: ["按昼夜计划","日夜配車計畫","Day/night plan","Nach Tag- und Nachtplan","По дневному и ночному плану","주간·야간 계획에 따라 배차","昼夜別の計画に従う","Seguir plano diurno e noturno"],
    baseFleetNote: ["白天和夜间分别用计划车辆数。排队变化时不加减。","白天和夜間分別使用規劃的車輛數。候車人數變化時不會增減。","Use the planned day and night targets without reacting to queues.","Die geplante Buszahl für Tag und Nacht gilt unabhängig von der Länge der Warteschlangen.","Число автобусов берётся из дневного и ночного плана и не меняется из-за очередей.","대기 인원에 따른 조정 없이 설정된 주간·야간 차량 수를 적용합니다.","昼夜それぞれ計画どおりの台数で運行し、待ち客が増減しても台数を変えません。","Usa as quantidades planejadas para o dia e para a noite, sem alterar a frota em função das filas."],
    adaptive: ["昼夜计划 + 客流调车","晝夜計畫＋依客流調整","Day/night plan + ridership","Tag/Nacht + Nachfrage","День/ночь + спрос","주야간 계획 + 수요 반영","昼夜計画 + 需要に応じた配車","Plano diurno/noturno + ajuste pelo fluxo de passageiros"],
    adaptiveNote: ["以昼夜计划为基础，参考实际载客和昨日同时段客流。持续排队且车厢拥挤时还会尝试分批加车。手动配车优先。","以晝夜計畫為基礎，參考實際載客與前一天同時段客流。持續排隊且車廂擁擠時還會嘗試分批加車。手動配車優先。","Start from the day/night plan and use actual occupancy and ridership at the same time yesterday. Persistent queues and crowded vehicles can trigger extra buses in small batches. Manual targets take priority.","Ausgehend vom Tag- und Nachtplan werden die tatsächliche Fahrzeugauslastung und das Fahrgastaufkommen gestern zur selben Zeit berücksichtigt. Bei anhaltenden Warteschlangen und überfüllten Bussen kann die Fahrzeugzahl schrittweise erhöht werden. Manuelle Vorgaben haben Vorrang.","Число автобусов меняется с учётом дневного и ночного плана, текущей заполняемости и, если есть данные, пассажиропотока в то же время вчера. При устойчивых очередях и высокой заполняемости также предпринимаются попытки увеличить число автобусов небольшими группами. Ручное назначение числа автобусов имеет приоритет.","주간·야간 계획을 기준으로 실제 탑승 상황과 전날 같은 시간대의 이용객 수를 반영합니다. 대기열이 지속되고 차내가 혼잡하면 소규모 증차도 시도합니다. 수동 배차가 우선합니다.","昼夜の計画台数を基に、現在の乗車状況と、利用可能な場合は前日の同じ時間帯の利用状況を参考に台数を調整します。行列が続き車内も混雑している場合は段階的な増車も試みます。手動配車が優先されます。","Usa o plano diurno e noturno como base, considera a ocupação real dos ônibus e o fluxo de passageiros no mesmo horário de ontem. Filas persistentes e ônibus lotados também podem levar ao acréscimo de veículos aos poucos. O ajuste manual tem prioridade."],
    gamePolicy: ["手动配车优先。解除后，模组线路会恢复所选的调度方式。","遊戲中手動指定的車輛數優先。解除後，由模組沿用已選的配車方式。","The game's vehicle count overrides dispatch. Clear that policy to use mod dispatch.","Die im Spiel festgelegte Fahrzeugzahl hat Vorrang. Heben Sie sie auf, um die Fahrzeugzuteilung des Mods zu nutzen.","Число автобусов, заданное в игре, имеет приоритет. Отмените эту настройку, чтобы автобусы распределял мод.","게임의 수동 차량 수 설정이 우선합니다. 해당 설정을 해제하면 모드 관리 노선은 지정된 배차 방식으로 돌아갑니다.","ゲームで指定した車両数が優先されます。MOD で配車するにはゲーム側の設定を解除してください。","A quantidade de ônibus definida pelo jogo tem prioridade. Desative esse ajuste para usar a distribuição do mod."],
    editedLine: ["检测到改名或改站，已暂停自动管理。","名稱或站序已修改，暫停自動管理。","Name or stops edited. Management paused.","Name oder Haltestellen geändert. Automatische Verwaltung pausiert.","Название или остановки изменились. Автоматическое управление приостановлено.","이름 또는 정류장이 변경되어 자동 관리가 일시 중지되었습니다.","路線名またはバス停の変更を検出し、自動管理を一時停止しました。","O nome ou os pontos da linha mudaram. Gerenciamento automático pausado."],
    lockedLine: ["锁定保护中","鎖定保護中","Protected","Geschützt","Под защитой","보호 중","保護中","Protegida"],
    actualPolicy: ["当前生效","目前套用的方式","In effect","Derzeit aktiv","Сейчас действует","현재 적용 중","適用中","Em vigor"],
    coverageDefinition: ["按勾选线路估算一车直达的出行比例。","按勾選路線估算一車直達的旅次比例。","Estimated share of trips that one selected bus line can serve directly.","Geschätzter Anteil der Fahrten mit einer direkten gewählten Buslinie.","Оценочная доля поездок, доступных без пересадок на одной из выбранных автобусных линий.","선택한 버스 노선 하나로 직행할 수 있는 통행의 추정 비율입니다.","選んだバス路線1本で直通できる移動の推計割合です。","Proporção estimada de viagens diretas em uma das linhas selecionadas."],
    planRate: ["预估直达覆盖率","預估直達涵蓋率","Direct coverage estimate","Geschätzte Direktabdeckung","Оценка прямого покрытия","직통 수요 충족률 추정","直通カバー率の推計","Estimativa de cobertura direta"],
    previewWeighted: ["按出行优先级加权后，覆盖率为 {count}%。","按出行優先順序加權後，涵蓋率為 {count}%。","Coverage after applying your trip priorities is {count}%.","Mit den gewählten Fahrtprioritäten beträgt die Abdeckung {count} %.","С учётом выбранных приоритетов охват поездок составляет {count}%.","통행 우선순위를 반영한 수요 충족률은 {count}%입니다.","設定した移動目的の優先度を反映したカバー率は {count}% です。","A cobertura após aplicar suas prioridades de viagem é de {count}%."],
    rolling: ["保留最近一个游戏日，随城市存档保存。随时可以预览。","保留最近一個遊戲日，隨城市存檔儲存。隨時可以預覽。","The last game day is saved with the city. Preview at any time.","Die Fahrtdaten des letzten Spieltags werden mit der Stadt gespeichert. Eine Vorschau ist jederzeit möglich.","В сохранении города остаются записи поездок за последний игровой день. Предпросмотр можно рассчитать в любое время.","게임 내 최근 하루 동안 기록된 통행은 도시 저장 파일에 함께 저장됩니다. 언제든지 미리 볼 수 있습니다.","ゲーム内の直近 1 日分の移動記録は街のセーブデータに保存されます。プレビューはいつでも作成できます。","Os registros do último dia de jogo são salvos com a cidade. Você pode gerar uma prévia a qualquer momento."],
    previewIntro: ["先计算预览，再从地图挑选线路。","先計算預覽，再從地圖挑選路線。","Preview service, then choose lines on the map.","Abdeckung prüfen und Routen zum Erstellen wählen.","Просмотрите охват и выберите маршруты для создания.","먼저 노선망 미리보기를 계산한 뒤 지도에서 노선을 선택하세요.","まずプレビューを計算し、地図から作成する路線を選んでください。","Veja a cobertura e escolha as rotas a gerar."],
    mapCovered: ["已覆盖起点","已涵蓋的出發點","Covered origins","Bediente Startpunkte","Обслуженные точки отправления","수요가 충족되는 출발지","バスで行ける移動の出発地","Origens atendidas"],
    mapMissed: ["未覆盖起点","未涵蓋的出發點","Uncovered origins","Unbediente Startpunkte","Необслуженные точки отправления","수요가 충족되지 않는 출발지","利用できない出発地","Origens sem atendimento"],
    mapUsage: ["点线路看站序 · 拖动平移 · 滚轮缩放","點路線看站序 · 拖動平移 · 滾輪縮放","Click a line for stops · Drag to pan · Scroll to zoom","Linie für Haltestellen anklicken · Karte ziehen · Scrollen zum Zoomen","Нажмите на линию, чтобы увидеть остановки · Перетаскивайте карту · Колесо меняет масштаб","노선을 눌러 정류장 보기 · 드래그하여 이동 · 스크롤하여 확대 또는 축소","路線をクリックして停留所を表示 · ドラッグで移動 · スクロールで拡大・縮小","Clique na linha para ver paradas · Arraste para mover · Role para ampliar ou reduzir"],
    focusReturn: ["返回全部线路","返回全部路線","Show all lines","Alle Linien anzeigen","Показать все линии","모든 노선 표시","すべての路線を表示","Mostrar todas as linhas"],
    headingLock: ["跟随镜头","跟隨鏡頭","Follow camera","Kameraausrichtung übernehmen","Следовать за камерой","카메라 따라가기","カメラの向きに合わせる","Seguir a câmera"],
    showStops: ["显示站点","顯示站點","Show stops","Haltestellen anzeigen","Остановки","정류장","停留所","Paradas"],
    lineHint: ["地图数字对应右侧方案编号","地圖數字對應右側方案編號","Map numbers match the route list","Kartennummern entsprechen der Routenliste","Номера на карте соответствуют номерам в списке линий.","지도 번호는 노선 리스트에 일치합니다","地図番号はルートリストに一致します","Os números do mapa batem com a lista de rotas."],
    directHint: ["按勾选的线路和站序生成。游戏找不到行车路径时会保留线路，请在“线路管理”里检查。","按勾選的路線和站序生成。遊戲找不到行車路徑時會保留路線，請在“路線管理”裡檢查。","Build the selected lines in the chosen stop order. If routing fails, the line stays in place. Check Service for details.","Erstellt die gewählten Linien mit der festgelegten Haltestellenfolge. Kann kein Fahrweg berechnet werden, bleibt die Linie auf der Karte. Details stehen unter „Linien“.","Создаёт выбранные линии с заданным порядком остановок. Если путь не удастся проложить, линия останется на карте. Подробности — в управлении линиями.","선택한 노선을 지정한 정차 순서대로 만듭니다. 경로를 찾지 못한 노선도 지도에 남습니다. 자세한 내용은 노선 관리에서 확인하세요.","選んだ路線を指定した停車順で作成します。経路を引けなかった路線も地図に残ります。詳細は路線管理で確認してください。","Cria as linhas selecionadas na ordem de paradas escolhida. Se o trajeto falhar, a linha fica no mapa. Veja os detalhes em Gerenciar linhas."],
    priorityHint: ["优先级越高，越优先把线路安排到这类出行经过的地方。调低后仍会考虑这类出行。","優先順序越高，越優先把路線安排到這類出行經過的地方。調低後仍會考慮這類出行。","Higher priorities favor routes serving those trips. Lower priority still includes these trips.","Linien für Fahrten mit höherer Priorität werden bevorzugt. Fahrten mit niedriger Priorität bleiben in der Planung.","Линии, обслуживающие более важные поездки, получают преимущество. Поездки с низким приоритетом тоже учитываются.","우선순위가 높은 통행을 지원하는 노선이 먼저 선택됩니다. 낮은 우선순위의 통행도 계획에 포함됩니다.","優先度が高い移動に対応する路線が優先されます。優先度が低い移動も計算に含まれます。","Linhas que atendem viagens de maior prioridade são favorecidas. As viagens de menor prioridade também entram no cálculo."],
    noServiceYet: ["当前还没有可查看的模组线路。","當前還沒有可檢視的模組路線。","No managed lines yet.","Noch keine verwalteten Linien.","Управляемых линий пока нет.","아직 모드에서 관리하는 노선이 없습니다.","管理中のバス路線はまだありません。","Ainda não há linhas gerenciadas pelo mod."],
    brief_autoSuggest: ["推荐新线","推薦新線","Suggestions","Vorschläge","Предложения","노선 제안","提案","Sugestões"],
    brief_autoRepair: ["恢复行车","恢復行車","Rerouting","Fahrweg reparieren","Восстановление движения","운행 복구","運行の復旧","Restabelecer circulação"],
    brief_autoExpand: ["增建线路","增建路線","Expansion","Erweiterung","расширение","노선 추가","路線の追加","Expansão"],
    brief_autoImprove: ["调整停站","調整停站","Stop changes","Halte anpassen","Изменение остановок","정차 조정","停車の見直し","Ajustar paradas"],
    brief_autoStructure: ["合并拆分","合併拆分","Merge/split","Zusammenlegen und teilen","Объединение и разделение","노선 통합·분할","統合・分割","Unir e dividir"],
    brief_autoRelocate: ["修复补站","修復補站","Stop recovery","Haltestellen wiederherstellen","Восстановление остановок","정류장 복구","バス停の復旧","Restaurar pontos de ônibus"],
    brief_autoJudge: ["自动定去留","自動決定去留","Trial decisions","Automatische Testentscheidung","Авторешение по итогам испытания","시험 운행 결과 자동 결정","試験結果の自動判定","Decisão automática após o teste"],
    modeLegend: ["放大查看站点 · 绿色可达 · 橙色有缺口","放大查看站點 · 綠色可達 · 橙色有缺口","Zoom for stops · green reachable · orange gaps","Zum Anzeigen der Haltestellen vergrößern · Grün: abgedeckt · Orange: Lücke","Увеличьте масштаб для просмотра остановок · Зелёный — охвачено · Оранжевый — нет","확대하여 정류장 보기 · 초록색은 충족, 주황색은 미충족","拡大してバス停を表示・緑は対応済み、オレンジは未対応","Amplie para ver os pontos · Verde indica cobertura e laranja indica lacunas"],
    howPick: ["点左侧看走向，右侧选是否生成","點左側看走向，右側選是否建立","Select a route to inspect it, tick to build","Links den Linienverlauf ansehen, rechts Linien zum Erstellen auswählen","Слева можно посмотреть путь, справа — отметить линии для создания","왼쪽에서 경로를 보고 오른쪽에서 만들 노선을 선택하세요","左側で経路を確認し、右側で作成する路線を選択","Veja o trajeto à esquerda e marque à direita as linhas a criar"],
    walkEstimate: ["按所选线路估算的出行可达性。","依所選路線估算出行可達性。","Estimated access using the selected lines.","Geschätzte Erreichbarkeit mit den ausgewählten Linien.","Оценка доступности по выбранным линиям.","선택한 노선을 이용한 통행 가능성을 추정합니다.","選択した路線を使った到達可能性の推計です。","Estimativa de acesso usando as linhas selecionadas."],
    shortDefault: ["按编号","按編號","By ID","Nummer","Номер","번호순","番号順","Número"],
    shortImpact: ["按影响","按影響","Impact","Effekt","Влияние","영향순","影響順","Impacto"],
    reachShort: ["预估直达", "預估直達", "Estimated direct", "Geschätzt direkt", "Прямой охват", "직행 추정", "直通推計", "Diretas estimadas"],
    networkHome: ["线网规划","線網規劃","Plan","Plan","Сеть","계획","計画","Plano"],
    serviceTab: ["线路管理","路線管理","Lines","Linien","Линии","노선","路線","Linhas"],
    autoTab: ["自动运营","自動營運","Automation","Automatik","Автоматика","자동 운영","自動化","Automação"],
    report: ["运营报告","營運報告","Report","Bericht","Отчёт","보고서","レポート","Relatório"],
    adjustRoutes: ["条数与详情","條數與詳情","Plan options","Optionen","Параметры","설정","詳細","Opções"],
    goList: ["返回名单","返回名單","Back to list","Zur Liste","К списку","목록","一覧に戻る","Voltar à lista"],
    layers: ["图层","圖層","Layers","Ebenen","Слои","레이어","レイヤー","Camadas"],
    onlyLine: ["单线 · {n} 号线","單線 · {n} 號線","Line {n}","Linie {n}","Линия {n}","{n}번","{n} 系統","Linha de ônibus {n}"],
    noDataTip: ["暂无实测出行，可按住宅、岗位和学校估算。","還沒有實測出行。可以先按住宅、崗位和學校估算。","No trips yet. Start with an estimate based on homes, jobs and schools.","Noch keine erfassten Fahrten. Beginnen Sie mit einer Schätzung anhand von Wohnungen, Arbeitsplätzen und Schulen.","Зафиксированных поездок пока нет. Для начала можно оценить спрос по жилью, рабочим местам и школам.","아직 통행 기록이 없습니다. 주거지·직장·학교를 바탕으로 통행을 추정해 시작하세요.","移動の記録がまだありません。住居・職場・学校をもとにした推定で始められます。","Ainda não há viagens registradas. Comece com uma estimativa baseada em moradias, empregos e escolas."],
    selectionCount: ["已选 {n} / {total} 条","已選 {n} / {total} 條","{n} of {total} selected","{n} von {total} gewählt","Выбрано {n} из {total}","{total}개 중 {n}개 선택","{total} 本中 {n} 本選択","{n} de {total} linhas selecionadas"],
    saveAndPlan: ["保存并重新规划","儲存並重新規劃","Save and replan","Speichern und neu planen","Сохранить и пересчитать","저장 후 다시 계획","保存して再計算","Salvar e recalcular"],
    saveFailed: ["设置未保存，请检查输入再试。","設定未儲存，請檢查輸入再試。","Could not save. Check the values and retry.","Die Einstellungen konnten nicht gespeichert werden. Prüfen Sie die Eingaben und versuchen Sie es erneut.","Настройки не сохранены. Проверьте введённые значения и повторите попытку.","입력 확인 후 다시 저장하세요.","入力を確認し再度保存してください。","Não foi possível salvar as configurações. Confira os valores e tente novamente."],
    notApplied: ["设置未应用，重算将更新名单","設定未應用，重算將更新名單","Unsaved changes · replanning updates the list","Nicht übernommene Einstellungen · Neuberechnung aktualisiert die Liste","Изменения не применены · Пересчёт обновит список","아직 적용하지 않은 설정 · 계획을 다시 계산하면 목록이 갱신됩니다","未反映の変更があります。再計算すると路線一覧が更新されます。","Alterações não aplicadas · Recalcular atualizará a lista"],
    originalPlan: ["按原预览生成 {count} 条","按原預覽生成 {count} 條","Build {count} from original preview","{count} aus alter Vorschau bauen","Создать по старому плану ({count})","기존 계획대로 {count}개 생성","元の案で {count} 本作成","Criar {count} do plano anterior"],
    originalReplace: ["沿用原预览，检查替换范围","沿用原預覽，檢查替換範圍","Check replacement with original preview","Ersetzung mit der ursprünglichen Vorschau prüfen","Проверить состав замены по исходному плану","기존 미리보기로 교체 범위 확인","元のプレビューで置き換え範囲を確認","Conferir o que será substituído na prévia original"],
    draftService: ["有未应用的调整，切换线路会保留","有未應用的調整，切換路線會保留","Unsaved changes kept while switching lines","Ungespeicherte Änderungen bleiben beim Linienwechsel im Entwurf erhalten.","Несохранённые изменения сохраняются как черновик при переключении между линиями.","다른 노선을 선택해도 저장하지 않은 변경은 초안으로 남습니다.","路線を切り替えても、未保存の変更は下書きに残ります。","Alterações não salvas ficam no rascunho ao trocar de linha."],
    inUse: ["当前 {v}","當前 {v}","Current {v}","Aktueller Stand {v}","Текущее значение: {v}","현재 {v}","現在 {v}","Atual {v}"],
    overview: ["概览","概覽","Overview","Übersicht","Обзор","개요","概要","Visão geral"],
    pendingElsewhere: ["待处理的建议或试运行属于其他线路（{n}）。当前线路不会被修改。","待處理的建議或試營運屬於其他路線（{n}）。目前這條路線不會被修改。","A pending suggestion or trial involves other lines ({n}). This line is unaffected.","Ein ausstehender Vorschlag oder Probebetrieb betrifft andere Linien ({n}). Diese Linie bleibt unverändert.","Предложение, подготовка или пробная эксплуатация относятся к другой линии ({n}). Эта линия не будет изменена.","검토할 제안 또는 시험 운행은 다른 노선({n})에 관한 것입니다. 현재 이 노선은 변경되지 않습니다.","確認待ちの提案、試験運行の準備または試験運行は別の路線（{n}）に関するものです。この路線は変更されません。","Uma sugestão ou operação em teste pendente pertence a outra linha ({n}). Esta linha não será alterada."],
    seePending: ["去自动运营查看","去自動營運檢視","Review in Automation","Unter „Automatik“ ansehen","Проверить в разделе «Автоматика»","자동 운영에서 확인","「自動化」で確認","Revisão em Automação"],
    waitDelta: ["平均候车变化 {v} 游戏分钟","平均候車變化 {v} 遊戲分鐘","Average wait change {v} game min","Änderung der mittleren Wartezeit: {v} Spielminuten","Изменение среднего времени ожидания: {v} игр. мин","평균 대기 시간 변화: 게임 내 {v}분","平均待ち時間の変化 {v} 分（ゲーム内）","Variação média da espera: {v} min de jogo"],
    footprint: ["占地宽度约 {n} 米","佔地寬度約 {n} 米","Footprint approx. {n} m","Fußabdruck ca. {n} m","Ширина занимаемого участка около {n} м","시설 너비 약 {n}m","設置幅 約{n} m","Largura aproximada ocupada: {n} m"],
    whileRunning: ["暂停后停止调车、修复与规划，现有公交照常运行。","暫停後停止調車、修復與規劃，現有公車照常執行。","Pausing stops adjustments, repairs and planning. Buses stay in service.","Beim Pausieren werden automatische Fahrzeugzuteilung, Reparaturen und Planung ausgesetzt. Bestehende Buslinien bleiben in Betrieb.","При паузе прекращаются изменения числа автобусов, ремонт и планирование. Автобусы продолжают ходить.","일시 정지하면 배차 조정, 복구 및 계획이 멈춥니다. 운행 중인 버스는 계속 다닙니다.","自動化を一時停止すると配車の調整、修復、計画を停止します。既存のバスは引き続き運行します。","Ao pausar, os ajustes, os reparos e o planejamento param. Os ônibus continuam em circulação."],
    grants: ["当前权限","目前權限","Permissions","Berechtigungen","Разрешения","권한","権限","Permissões"],
    liveReport: ["共 {n} 条线路　运营车辆 {v} 辆　车上乘客 {p} 人","共 {n} 條路線　營運車輛 {v} 輛　車上乘客 {p} 人","Routes {n} · Buses in service {v} · On board {p}","Linien {n} · Busse im Einsatz {v} · Fahrgäste in Bussen {p}","Линий {n} · Автобусов на линии {v} · Пассажиров в автобусах {p}","노선 {n}개 · 운행 차량 {v}대 · 탑승객 {p}명","路線数 {n}・運行中のバス {v}台・乗車中 {p}人","Linhas {n} · Ônibus em circulação {v} · Passageiros a bordo {p}"],
    snapshotInfo: ["按异常和候车人数排序。显示本次检查的情况，点击线路查看趋势和处理建议。","按異常和候車人數排序。顯示本次檢查的情況，點選路線檢視趨勢和處理建議。","Latest check, ordered by service issues and queue size. Select a line for trends and actions.","Letzte Prüfung, sortiert nach Störungen und Zahl der Wartenden. Wählen Sie eine Linie für den Verlauf und verfügbare Aktionen.","Последняя проверка. Линии отсортированы по проблемам и длине очереди. Выберите линию для просмотра истории и действий.","최근 점검 결과를 운행 문제와 대기 인원 순으로 표시합니다. 노선을 선택해 추이와 작업을 확인하세요.","最新の確認結果です。運行上の問題と待ち客の数で並べています。路線を選んで推移や操作を確認できます。","Última verificação, ordenada por problemas de operação e tamanho das filas. Selecione uma linha para ver o histórico e as ações."],
    inspectLine: ["管理","管理","Manage","Öffnen","Открыть","열기","開く","Abrir"],
    originCounts: ["出行起点　已覆盖 {served} 趟　·　未覆盖 {missed} 趟","出行起點　已涵蓋 {served} 趟　·　未涵蓋 {missed} 趟","Origins   {served} served  ·  {missed} unserved","Startpunkte · {served} Fahrten abgedeckt · {missed} Fahrten nicht abgedeckt","Пункты отправления   обслужено {served}  ·  не обслужено {missed}","통행 출발지 · 충족 {served}건 · 미충족 {missed}건","移動の出発地 · 対応済み {served} 件 · 未対応 {missed} 件","Origens   {served} atendidas  ·  {missed} não atendidas"],
    unpicked: ["未采纳","未採納","Excluded","Ausgeschlossen","Исключено","제외됨","除外","Excluída"],
    wholeMap: ["全路网","全路網","All roads","Alle Straßen","Все дороги","모든 도로","全道路","Todas as vias"],
    backMap: ["回到地图","回到地圖","Back to map","Zurück zur Karte","Назад к карте","지도로 돌아가기","地図に戻る","Voltar ao mapa"],
    included: ["已采纳","已採納","Included","Enthalten","Включено","포함됨","採用済み","Incluída"],
    appendBrief: ["保留 {old} 条，另加 {count} 条。请检查重复。","保留原有 {old} 條，新增 {count} 條。請避免重複產生。","Keep {old} and add {count}. Check for duplicates.","Behalte {old}, füge {count} hinzu. Auf Duplikate prüfen.","Сохранить {old}, добавить {count}. Проверьте дубликаты.","{old}개 유지, {count}개 추가. 중복을 확인하세요.","{old} 件を維持し {count} 件を追加します。重複にご注意ください。","Manter {old} e adicionar {count}. Verifique duplicatas."],
    routeLimit: ["推荐条数","推薦條數","Route limit","Linienbegrenzung","Лимит маршрутов","노선 한도","路線数の上限","Limite de rotas"],
    unlimited: ["不限","不限","All","Alle","Все","전체","すべて","Todas"],
    custom: ["自定义","自訂","Custom","Benutzerdefiniert","Другое","사용자 지정","カスタム","Personalizado"],
    applyCount: ["更新","更新","Update","Aktualisieren","Обновить","업데이트","更新","Atualizar"],
    invalidLimit: ["请输入有效整数。主规划可填 0 表示不限，追加规划须填正整数。","請輸入有效整數。主規劃可填 0 表示不限，追加規劃須填正整數。","Enter a valid integer. In the main plan, 0 means unlimited; additions require a positive integer.","Geben Sie eine gültige ganze Zahl ein. In der Hauptplanung bedeutet 0 unbegrenzt; beim Hinzufügen von Linien ist eine positive ganze Zahl erforderlich.","Введите допустимое целое число. В основном плане 0 означает отсутствие ограничения; для добавления линий нужно положительное целое число.","유효한 정수를 입력하세요. 기본 계획에서는 0이 제한 없음을 뜻하며, 추가 계획에서는 양의 정수만 입력할 수 있습니다.","0以上の整数を入力してください。0は無制限です（追加する路線数には正の整数を入力）。","Insira um número inteiro válido. No planejamento principal, 0 significa ilimitado; para adicionar linhas, use um inteiro positivo."],
    weightedRate: ["加权直达覆盖率","加權直達涵蓋率","Weighted direct coverage","Gewichtete Direktabdeckung","Взвешенное прямое покрытие","가중 직통 수요 충족률","加重直通カバー率","Cobertura direta ponderada"],
    picked: ["已选线路","已選路線","Selected","Ausgewählt","Выбрано","선택됨","選択中","Selecionadas"],
    offered: ["候选线路","候選路線","Candidates","Kandidaten","Кандидаты","후보","候補","Candidatas"],
    records: ["实测出行","實測出行","Recorded trips","Aufgezeichnete Fahrten","Записанные поездки","기록된 통행","記録トリップ","Viagens registradas"],
    collection: ["已观察 {minutes} 游戏分钟","已觀察 {minutes} 遊戲分鐘","{minutes} in-game minutes observed","{minutes} Spielminuten beobachtet","Наблюдение: {minutes} игровых минут","게임 내 {minutes}분 관측 완료","ゲーム内で {minutes} 分間観測","{minutes} minutos de jogo observados"],
    tileDetails: ["覆盖明细","涵蓋明細","Breakdown","Aufschlüsselung","Разбивка","세부 내역","内訳","Detalhamento"],
    unservedCount: ["未覆盖 {count} 趟","未涵蓋 {count} 趟","{count} unserved","{count} nicht abgedeckte Fahrten","Не обслужено: {count}","미충족 통행 {count}건","未対応 {count} 件","{count} não atendidas"],
    clearPicks: ["全不选","全不選","Clear","Auswahl aufheben","Сбросить","지우기","クリア","Limpar"],
    searchMore: ["更多候选","更多候選","Find more","Mehr finden","Найти ещё","더 찾기","さらに検索","Buscar mais"],
    restoreChoice: ["推荐方案","推薦方案","Recommended","Empfohlen","Рекомендуемые","추천","おすすめ","Recomendadas"],
    pickAll: ["全部采纳","全部採納","Select all","Alle auswählen","Выбрать все","모두 선택","すべて選択","Selecionar todas"],
    pickHint: ["点线路查看站序","點路線查看站序","Click a route for stops","Linie anklicken für Haltestellen","Нажмите линию, чтобы увидеть остановки","노선을 클릭하면 정류장 표시","路線をクリックで停留所を表示","Clique numa rota para ver paradas"],
    zeroPicks: ["请先选择要生成的线路","請先選擇要產生的路線","Select at least one route","Mindestens eine Linie auswählen","Выберите хотя бы одну линию","노선을 하나 이상 선택하세요","路線を1つ以上選択してください","Selecione ao menos uma rota"],
    noModel: ["请至少选择一种新站点样式","請至少選擇一種新站點樣式","Select at least one stop style","Mindestens einen Haltestellenstil auswählen","Выберите хотя бы один стиль остановок","정류장 스타일을 하나 이상 선택하세요","停留所スタイルを1つ以上選択してください","Selecione ao menos um estilo de parada"],
    hubsChanged: ["专线终点有改动，请重新计算预览","專線終點有改動，請重新計算預覽","Recalculate to update shuttle terminals","Vorschau neu berechnen, um die Endpunkte der Zubringerlinien zu aktualisieren","Пересчитайте, чтобы обновить терминалы шаттлов","셔틀 종점을 갱신하려면 다시 계산하세요","シャトル終点を更新するには再計算してください","Recalcule a prévia para atualizar os terminais das linhas de ligação"],
    routeView: ["线路预览","路線預覽","Route preview","Linienvorschau","Предпросмотр маршрутов","노선 미리보기","路線プレビュー","Prévia das rotas"],
    startTip: ["预览不会改动现有线路。","預覽不會改動現有路線。","Previewing keeps existing routes intact.","Die Vorschau lässt bestehende Linien unverändert.","Предпросмотр не меняет существующие маршруты.","미리보기는 기존 노선을 변경하지 않습니다.","プレビューでは既存の路線は変わりません。","A prévia mantém as rotas existentes intactas."],
    adjust: ["重算预览","重算預覽","Recalculate","Neu berechnen","Пересчитать","다시 계산","再計算","Recalcular"],
    keepOld: ["追加","追加","Append","Anhängen","Добавить","추가","追加","Acrescentar"],
    replaceOld: ["替换模组线路","替換模組路線","Replace managed lines","Vom Mod verwaltete Linien ersetzen","Заменить линии мода","모드 관리 노선 교체","MOD管理路線を置き換える","Substituir linhas do mod"],
    emptyFleet: ["暂无运营数据","暫無營運資料","No operational data yet","Noch keine Betriebsdaten","Данных об эксплуатации пока нет","아직 운영 데이터 없음","運行データはまだありません","Sem dados operacionais ainda"],
    vehicleModels: ["公交车型","公車車型","Bus models","Busmodelle","Модели автобусов","버스 차종","バス車種","Modelos de ônibus"],
    vehicleScope: ["本次生成的线路使用勾选的车型。", "這次建立的路線使用選取的車型。", "New lines use the selected bus models.", "Neue Linien nutzen die gewählten Busmodelle.", "Новые маршруты используют выбранные модели автобусов.", "새 노선에는 선택한 차종을 사용합니다.", "新設路線には選択した車種を使います。", "As novas linhas usam os modelos de ônibus selecionados."],
    vehicleEmpty: ["没有可选车型，请检查公交车场及其升级。","沒有可選車型，請檢查公車車庫及其升級。","No compatible models. Check bus depots and upgrades.","Keine passenden Modelle. Busdepots und Erweiterungen prüfen.","Нет подходящих моделей. Проверьте автобусные парки и улучшения.","선택할 차종이 없습니다. 버스 차고지와 업그레이드를 확인하세요.","対応車種がありません。バス車庫とアップグレードを確認してください。","Nenhum modelo compatível. Verifique as garagens de ônibus e as melhorias."],
    chooseBus: ["请至少选择一种公交车型","請至少選擇一種公車車型","Select at least one bus model","Mindestens ein Busmodell auswählen","Выберите хотя бы одну модель автобуса","버스 차종을 하나 이상 선택하세요","バス車種を1つ以上選択してください","Selecione pelo menos um modelo de ônibus"],
    assetsChanged: ["可用资产已变化，请重新确认选择。","可用資產已變更，請重新確認選擇。","Available assets changed. Review your selection.","Verfügbare Inhalte geändert. Auswahl prüfen.","Доступные объекты изменились. Проверьте выбор.","사용 가능한 자산이 변경되었습니다. 선택을 확인하세요.","利用可能なアセットが変わりました。選択を見直してください。","Os itens disponíveis mudaram. Confira sua seleção."],
    styleTool: ["站点样式","站點樣式","Stops","Haltestellenmodelle","Модели остановок","정류장","停留所","Paradas"],
    hubTool: ["枢纽专线","接駁專線","Shuttles","Zubringer zu Verkehrsknoten","Маршруты к пересадочным узлам","거점 연결 노선","連絡路線","Linhas de ligação"],
    planTool: ["规划设置","規劃設定","Settings","Einstellungen","Настройки","설정","設定","Configurações"],
    briefDetails: ["运营结果","營運結果","Results","Ergebnisse","Результаты","결과","結果","Resultados"],
    preferencesTip: ["在顶部设置专线终点、出行优先级和步行距离。","在頂部設定專線終點、出行優先順序和步行距離。","Use the top menu to set terminals, trip priorities and walking distances.","Nutze die Werkzeuge oben, um Endpunkte, Fahrtprioritäten und Fußwege festzulegen.","Инструменты сверху задают терминалы, приоритеты поездок и дистанции пешком.","상단 도구로 종점, 통행 우선순위 및 도보 거리를 설정하세요.","上のツールで終点、トリップ優先度、徒歩距離を設定します。","Use o menu superior para definir terminais, prioridades de viagem e distâncias a pé."],
    appendMode: ["追加线路","追加路線","Append","Linien hinzufügen","Добавить","추가","追加","Acrescentar"],
    replaceMode: ["替换模组线网","替換模組路網","Replace generated network","Generiertes Netz ersetzen","Заменить сгенерированную сеть","모드가 생성한 노선망 교체","MOD管理路線網を置き換える","Substituir rede gerada"],
    replaceHint: ["先暂停 {old} 条旧线并生成 {count} 条。可检查后恢复旧网。手绘和受保护线路保留。","先暫停 {old} 條舊線並產生 {count} 條。檢查後可還原舊網，保留手繪和受保護路線。","Pause {old} routes and create {count}. You can restore the previous network. Protected and hand-drawn routes remain.","Den Betrieb der bisherigen {old} Linien vorübergehend aussetzen und {count} neue erstellen. Das bisherige Netz kann wiederhergestellt werden. Manuell erstellte und geschützte Linien bleiben erhalten.","Приостановить {old} прежних линий и создать {count} новых. Можно восстановить прежнюю сеть. Линии, созданные вручную, и защищённые линии сохранятся.","기존 노선 {old}개를 일시 중지하고 새 노선 {count}개를 생성합니다. 확인 후 기존 노선망을 복원할 수 있습니다. 직접 만든 노선과 보호된 노선은 유지됩니다.","{old} 路線を休止して {count} 路線を作成します。以前の路線網に戻せます。保護された路線と手動路線は維持されます。","Pausar {old} linhas e criar {count}. Pode restaurar a rede anterior. Linhas protegidas e manuais ficam."],
    reviewReplace: ["检查替换范围","檢查替換範圍","Review replacement","Umfang der Ersetzung prüfen","Проверить, что будет заменено","교체 범위 검토","置き換え範囲を確認","Conferir o que será substituído"],
    yesReplace: ["暂停 {old} 条并生成 {count} 条","暫停 {old} 條並產生 {count} 條","Pause {old} and create {count}","Betrieb von {old} Linien aussetzen, {count} neue erstellen","Приостановить {old}, создать {count}","기존 노선 {old}개 운행 일시 중지 및 새 노선 {count}개 생성","{old} 件を休止し {count} 件を作成","Pausar {old} e criar {count}"],
    moreRoutes: ["继续搜索更多线路","繼續搜尋更多路線","Find more routes","Weitere Routen finden","Найти ещё маршруты","노선 더 찾기","さらに路線を検索","Buscar mais rotas"],
    noMore: ["当前路网与需求下已找不到新候选。","目前路網與需求下已找不到新候選。","No more candidates for this network and demand.","Keine weiteren Kandidaten für dieses Netz und diesen Bedarf.","Больше кандидатов для этой сети и спроса нет.","이 네트워크와 수요에 더 이상 후보가 없습니다.","このネットワークと需要では新しい候補はありません。","Não há mais candidatas para esta rede e demanda."],
    moreHint: ["已找到 {count} 条候选。继续搜索会保留勾选并展示新增候选，按批次计算，批次数不限。","已找到 {count} 條候選。繼續搜尋會保留勾選並顯示新增候選，按批次計算，批次數不限。","{count} candidates. Each search keeps your selection and shows additional routes. Repeat as needed.","{count} Kandidaten. Jede Suche behält deine Auswahl und zeigt zusätzliche Routen. Beliebig wiederholbar.","Кандидатов: {count}. Каждый поиск сохраняет выбор и показывает дополнительные маршруты. Повторяйте по мере необходимости.","후보 {count}개. 검색할 때마다 선택이 유지되며 추가 노선이 표시됩니다. 필요할 때 반복하세요.","候補 {count} 件。検索のたびに選択は保持され、追加の路線が表示されます。必要に応じて繰り返してください。","{count} candidatas. Cada busca mantém sua seleção e mostra rotas adicionais. Repita conforme necessário."],
    resetPicks: ["取消全部勾选","取消全部勾選","Deselect all","Alle abwählen","Снять все","모두 해제","すべて選択解除","Desmarcar todas"],
    countHint: ["切换推荐条数会更新推荐名单。重新计算预览会清空手动勾选。","切換推薦條數會更新推薦名單。重新計算預覽會清空手動勾選。","Changing the count updates recommendations. Recalculating the plan resets manual choices.","Eine geänderte Anzahl aktualisiert die Empfehlungen. Neuberechnung setzt manuelle Auswahl zurück.","Изменение количества обновляет рекомендации. Пересчёт сбрасывает ручной выбор.","개수를 바꾸면 추천이 갱신됩니다. 다시 계산하면 수동 선택이 초기화됩니다.","件数を変えるとおすすめが更新されます。再計算すると手動の選択はリセットされます。","Mudar a quantidade atualiza as recomendações. Recalcular o plano redefine as escolhas manuais."],
    measuring: ["正在重算所选线路覆盖与配车…","正在重算所選路線涵蓋與配車…","Updating coverage and fleet…","Abdeckung und Flotte werden aktualisiert …","Обновление охвата и автопарка…","선택한 노선의 수요 충족률 및 배차 다시 계산 중…","カバレッジと車両を更新中…","Atualizando cobertura e frota…"],
    chosenFleet: ["所选线路预计需 {day} 辆（日）／{night} 辆（夜）","所選路線預計需 {day} 輛（日）／{night} 輛（夜）","Estimated buses for selection · {day} day / {night} night","Geschätzte Busse für Auswahl · {day} Tag / {night} Nacht","Оценка числа автобусов для выбранных линий · Днём {day} / ночью {night}","선택 예상 차량 · 주간 {day}대 / 야간 {night}대","選択の想定車両 · 昼 {day} 台 / 夜 {night} 台","Ônibus estimados para a seleção · {day} dia / {night} noite"],
    cancelPlan: ["取消本次规划","取消本次規劃","Cancel plan","Plan abbrechen","Отменить план","계획 취소","計画をキャンセル","Cancelar plano"],
    monitorNote: ["实际发车受排队、手动设置和车库影响。锁定可保护线路不被自动调整。","實際發車受排隊、手動設定和車庫影響。鎖定可防止自動調整。","Queues, manual settings and depots affect dispatch. Lock a route to prevent automatic adjustments.","Warteschlangen, Einstellungen und Depots beeinflussen den Einsatz. Sperren schützt vor automatischer Anpassung.","Очереди, настройки и депо влияют на выпуск. Блокировка защищает от автоматических изменений.","대기열, 수동 설정과 차고지가 배차에 영향을 줍니다. 잠금으로 자동 조정을 방지합니다.","待機列、手動設定、車庫が配車に影響します。ロックで自動変更を防げます。","Filas, ajustes manuais e garagens afetam o despacho. Bloqueie para evitar ajustes automáticos."],
    fleetDetail: ["在车 {aboard} 人 · 候车 {waiting} 人 · 正在上客 {boarding} 辆","在車 {aboard} 人 · 候車 {waiting} 人 · 正在上客 {boarding} 輛","{aboard} aboard · {waiting} waiting · {boarding} buses boarding","{aboard} an Bord · {waiting} wartend · Einstieg an {boarding} Bussen","{aboard} в салоне · {waiting} ожидают · {boarding} автобусов на посадке","탑승 {aboard}명 · 대기 {waiting}명 · 승객 승차 중인 버스 {boarding}대","車内 {aboard} 人 · 待ち客 {waiting} 人 · 乗降扱い中のバス {boarding} 台","{aboard} a bordo · {waiting} aguardando · {boarding} ônibus recebendo passageiros"],
    accessDetail: ["配车 {vehicles} / 基准 {target} · 步行接入 {access}/{stops} 站","配車 {vehicles} / 基準 {target} · 步行接入 {access}/{stops} 站","{vehicles} buses / {target} planned · {access}/{stops} stops linked","{vehicles} Busse / {target} geplant · {access}/{stops} Haltestellen mit Fußweganbindung","Автобусов на линии: {vehicles} / план: {target} · Пеший доступ к {access}/{stops} остановкам","배차 {vehicles}대 / 기준 {target}대 · 보행 연결 정류장 {access}/{stops}곳","車両 {vehicles} 台 / 計画 {target} 台 · 徒歩接続 {access}/{stops} 停留所","{vehicles} ônibus / {target} previstos · Acesso a pé em {access}/{stops} pontos"],
    brokenLeg: ["首个失败路段为第 {firstFailure} 段，共 {failed} 段失败","首個失敗路段為第 {firstFailure} 段，共 {failed} 段失敗","First failed leg {firstFailure} · {failed} failures","Erster fehlgeschlagener Abschnitt {firstFailure} · {failed} Fehler","Первый сбойный участок {firstFailure} · сбоев: {failed}","첫 실패 구간 {firstFailure} · 실패 {failed}개","最初の失敗区間 {firstFailure} · 失敗 {failed} 件","Primeiro trecho com falha {firstFailure} · {failed} falhas"],
    title: ["公交线网","公車路網","Bus network","Busnetz","Автобусная сеть","버스 노선망","バスネットワーク","Rede de ônibus"],
    settings: ["规划设置","規劃設定","Planning settings","Planungseinstellungen","Настройки планирования","계획 설정","計画設定","Configurações de planejamento"],
    close: ["关闭线网面板","關閉路網面板","Close network panel","Netzpanel schließen","Закрыть панель сети","노선망 창 닫기","ネットワークパネルを閉じる","Fechar painel da rede"],
    loading: ["正在读取线网","正在讀取路網","Reading the network","Netz wird geladen","Загрузка сети","노선망 데이터 읽는 중","ネットワークを読み込み中","Lendo a rede"],
    preview: ["计算线路预览","計算路線預覽","Preview routes","Routenvorschau","Предпросмотр маршрутов","노선 미리보기","路線プレビュー","Prévia das rotas"],
    updatePreview: ["查看该条数","查看此條數","Compare this count","Diese Anzahl vergleichen","Сравнить это число","이 개수 비교","この件数と比較","Comparar esta quantidade"],
    refreshPreview: ["重新计算预览","重新計算預覽","Recalculate preview","Vorschau neu berechnen","Пересчитать предпросмотр","미리보기 다시 계산","プレビューを再計算","Recalcular prévia"],
    applyDirect: ["直接生成所选 {count} 条线路","直接產生所選 {count} 條路線","Generate {count} selected routes as-is","{count} gewählte Routen unverändert erstellen","Создать {count} выбранных маршрутов как есть","선택한 {count}개 노선 그대로 생성","選択した {count} 路線をそのまま生成","Gerar {count} rotas selecionadas como estão"],
    recommendedOnly: ["筛选推荐线路","篩選推薦路線","Recommended routes","Empfohlene Routen","Рекомендуемые маршруты","추천 노선","おすすめ路線","Rotas recomendadas"],
    unfilteredRoutes: ["采用全部候选","採用全部候選","Use all candidates","Alle Kandidaten verwenden","Использовать все предложенные линии","모든 후보 사용","全候補を使用","Usar todas as candidatas"],
    excludeRoute: ["不采纳","不採納","Exclude","Ausschließen","Исключить","제외","除外","Excluir"],
    mapUpdating: ["正在更新覆盖率，显示上次结果","正在更新涵蓋率，顯示上次結果","Updating coverage. Showing the previous result.","Abdeckung wird aktualisiert. Voriges Ergebnis wird angezeigt.","Показывается предыдущий результат, пока обновляется охват.","수요 충족률 갱신 중 · 이전 결과를 표시합니다.","カバー範囲を更新中です。前回の結果を表示しています。","Atualizando a cobertura. Exibindo o resultado anterior."],
    mapInspectKey: ["方向键平移，回车查看出行点", "方向鍵平移，按 Enter 查看出發點", "Use arrows to pan and Enter to inspect origins.", "Mit Pfeiltasten verschieben und mit Eingabe Startpunkte prüfen.", "Стрелки перемещают карту, Enter показывает точки отправления.", "방향키로 이동하고 Enter로 출발지를 확인하세요.", "矢印キーで移動し、Enter で出発地を確認します。", "Use as setas para mover e Enter para examinar origens."],
    selectResults: ["选中搜索结果", "選取搜尋結果", "Select search results", "Suchergebnisse auswählen", "Выбрать результаты поиска", "검색 결과 선택", "検索結果を選択", "Selecionar resultados da busca"],
    clearResults: ["取消选中搜索结果", "取消選取搜尋結果", "Deselect search results", "Auswahl der Suchergebnisse aufheben", "Снять выбор с результатов поиска", "검색 결과 선택 해제", "検索結果の選択を解除", "Desmarcar resultados da busca"],
    depotConflict: ["{depots} · 支持 {energy}", "{depots} · 支援 {energy}", "{depots} · Supports {energy}", "{depots} · Unterstützt {energy}", "{depots} · Поддерживает {energy}", "{depots} · 지원 에너지원 {energy}", "{depots} · 対応動力 {energy}", "{depots} · Aceita {energy}"],
    depotModelsMissing: ["没有可补选的兼容车型。请检查车场升级和已加载的车型。", "沒有可加選的相容車型。請檢查車庫升級和已載入的車型。", "No compatible models to add. Check depot upgrades and loaded buses.", "Keine weiteren passenden Modelle. Depot-Upgrades und geladene Busse prüfen.", "Нет подходящих моделей. Проверьте улучшения парков и загруженные автобусы.", "추가할 수 있는 차종이 없습니다. 차고지 업그레이드와 불러온 버스를 확인하세요.", "追加可能な対応車種がありません。車庫のアップグレードと読み込んだ車種を確認してください。", "Sem modelos compatíveis para adicionar. Verifique as melhorias das garagens e os ônibus carregados."],
    depotAddModel: ["补选 {model}", "加選 {model}", "Add {model}", "{model} hinzufügen", "Добавить {model}", "{model} 추가", "{model} を追加", "Adicionar {model}"],
    energyFuel: ["燃油", "燃油", "fuel", "Kraftstoff", "топливо", "연료", "燃料", "combustível"],
    energyElectricity: ["电力", "電力", "electricity", "Strom", "электроэнергию", "전기", "電力", "eletricidade"],
    energyHydrogen: ["氢能", "氫能", "hydrogen", "Wasserstoff", "водород", "수소", "水素", "hidrogênio"],
    energyNone: ["无指定能源","無指定能源","no specific energy type","kein bestimmter Energietyp","Тип энергии не указан","지정 에너지원 없음","動力の指定なし","nenhuma fonte específica"],
    trialModelsUnavailable: ["原线路的车型现已无法派出，无法开始试运行。", "原路線的車型目前無法派出，無法開始試營運。", "The original bus models cannot be dispatched. The trial could not start.", "Die bisherigen Busmodelle können nicht eingesetzt werden. Der Probebetrieb konnte nicht beginnen.", "Исходные модели нельзя выпустить на маршрут. Пробный запуск невозможен.", "기존 차종을 배차할 수 없어 시범 운행을 시작할 수 없습니다.", "元の車種を配車できないため、試験運行を開始できません。", "Os modelos da linha original não podem ser despachados. O teste não pôde começar."],
    assetAutomationScope: ["站牌和车型的勾选仅用于手动生成。自动增建使用当前可用资产，补站优先沿用邻站样式。","站牌和車型的選取僅用於手動建立。自動增建使用目前可用的資產，補站優先沿用相鄰站點的樣式。","Model choices apply to manual builds. Automatic additions use available assets. Stop repairs prefer the neighboring stop style.","Die Modellauswahl gilt für die manuelle Erstellung von Linien. Automatische Ergänzungen nutzen verfügbare Assets. Beim Ersetzen fehlender Haltestellen wird das Modell der benachbarten Haltestelle bevorzugt.","Выбор моделей действует при ручном строительстве. Автоматическое расширение использует доступные объекты. При ремонте предпочтителен стиль соседней остановки.","차종과 정류장 유형 선택은 수동 생성에 적용됩니다. 자동 추가는 가용 에셋을 사용하며 정류장 복구는 인근 유형을 우선합니다.","バス停の外観と車種の選択は手動作成にのみ適用されます。自動追加では利用可能なアセットを使い、バス停の復旧では近くのバス停と同じ外観を優先します。","A escolha dos modelos vale para a criação manual. A expansão automática usa os ativos disponíveis. Reparos preferem o estilo do ponto vizinho."],
    stopModels: ["新站点样式","新站點樣式","New stop styles","Neue Haltestellenstile","Новые стили остановок","새 정류장 스타일","新しい停留所スタイル","Novos estilos de parada"],
    scrollPanel: ["上下滚动设置","上下捲動設定","Scroll planner settings","Planungseinstellungen scrollen","Прокрутка настроек","계획 설정 스크롤","計画設定をスクロール","Rolar configurações"],
    clearCityBusLines: ["删除全市公交线路", "刪除全市公車路線", "Delete all city bus lines", "Alle Buslinien der Stadt löschen", "Удалить все автобусные маршруты города", "도시의 모든 버스 노선 삭제", "市内の全バス路線を削除", "Excluir todas as linhas de ônibus da cidade"],
    clearCityBusLinesDescription: ["永久删除全市公交线路，包括手绘线路、受保护线路和其他模组创建的公交线路。地铁、电车等其他交通线路、车站和道路会保留。","永久刪除全市公車路線，包括手動建立、受保護及其他模組建立的公車路線。捷運、輕軌等其他運輸路線、車站和道路會保留。","Permanently deletes all city bus lines, including player-built and protected lines and lines created by other mods. Other transit lines, stops and roads are kept.","Löscht alle Buslinien der Stadt dauerhaft, auch selbst erstellte, geschützte und von anderen Mods erstellte Buslinien. Linien anderer Verkehrsmittel, Haltestellen und Straßen bleiben bestehen.","Навсегда удаляет все автобусные маршруты города, включая созданные игроком, защищённые и созданные другими модами. Маршруты других видов транспорта, остановки и дороги сохраняются.","도시의 모든 버스 노선을 영구 삭제합니다. 플레이어가 만든 노선, 보호된 노선, 다른 모드에서 만든 버스 노선도 포함합니다. 지하철과 트램 등 다른 교통 노선은 유지되며 모든 정류장과 도로도 그대로 남습니다.","プレイヤーが作成した路線、保護された路線、他のMODが作成した路線を含む、市内の全バス路線を完全に削除します。他の交通路線、停留所、道路は残ります。","Exclui permanentemente todas as linhas de ônibus da cidade, inclusive as criadas pelo jogador, as protegidas e as criadas por outros mods. Outras linhas de transporte, paradas e vias permanecem."],
    confirmCityBusLines: ["确认删除全市公交线路","確認刪除全市公車路線","Confirm deletion of all city bus lines","Löschen aller Buslinien bestätigen","Подтвердить удаление всех автобусных маршрутов города","도시의 모든 버스 노선 삭제 확인","市内の全バス路線の削除を確認","Confirmar a exclusão de todas as linhas de ônibus"],
    activeLineCount: ["已生成 {count} 条","已產生 {count} 條","{count} generated","{count} erstellt","Создано: {count}","{count}개 생성됨","{count} 件生成済み","{count} geradas"],
    interruptedLines: ["{count} 条线路中断，请检查站点或道路","{count} 條路線中斷，請檢查站點或道路","{count} lines interrupted. Check roads and stops.","{count} Linien unterbrochen. Straßen und Haltestellen prüfen.","Прервано линий: {count}. Проверьте дороги и остановки.","{count}개 노선 중단. 도로와 정류장을 확인하세요.","{count} 路線が途絶しています。道路と停留所を確認してください。","{count} linhas interrompidas. Verifique ruas e paradas."],
    recalculatingLines: ["游戏正在重新寻路：{count} 条","遊戲正在重新尋路：{count} 條","Game rerouting: {count} lines","Spiel routet neu: {count} Linien","Игра перепрокладывает: {count} линий","게임 경로 재탐색: {count}개 노선","ゲームが再探索中: {count} 路線","Jogo recalculando rotas: {count} linhas"],
    previewHeading: ["公交线网规划","公車路網規劃","Bus network planner","Busnetz-Planer","Планировщик автобусной сети","버스 노선망 계획","バスネットワークプランナー","Planejador de rede de ônibus"],
    lineLimit: ["最多推荐几条线路","最多推薦幾條路線","Maximum recommendations","Maximale Empfehlungen","Макс. рекомендаций","최대 추천 수","おすすめ上限","Máximo de recomendações"],
    allAvailable: ["推荐条数不限","推薦條數不限","Unlimited recommendations","Unbegrenzte Empfehlungen","Без ограничений","추천 무제한","おすすめ無制限","Recomendações ilimitadas"],
    routeCount: ["最多 {count} 条","最多 {count} 條","Up to {count} routes","Bis zu {count} Routen","До {count} маршрутов","최대 {count}개 노선","最大 {count} 路線","Até {count} rotas"],
    routeList: ["线路列表","路線清單","Routes","Routen","Маршруты","노선","路線","Rotas"],
    routesSelected: ["选中 {count} 条","選中 {count} 條","{count} selected","{count} ausgewählt","Выбрано: {count}","{count}개 선택됨","{count} 件選択","{count} selecionadas"],
    covered: ["{covered} / {recorded} 趟实测出行预计可直达", "{covered} / {recorded} 趟實測旅次預計可直達", "{covered} / {recorded} observed trips could travel directly", "{covered} von {recorded} erfassten Fahrten mit Direktverbindung", "{covered} из {recorded} наблюдаемых поездок доступны напрямую", "실측 {recorded}건 중 {covered}건이 직행 가능", "観測した {recorded} 件のうち {covered} 件が直通可能", "{covered} de {recorded} viagens observadas poderiam ir direto"],
    evaluatedPairs: ["{covered} / {total} 对可寻路起终点得到服务","{covered} / {total} 對可尋路起終點獲得服務","{covered} / {total} routable origin–destination pairs served","{covered} / {total} Start-Ziel-Paare mit berechenbarem Fahrweg abgedeckt","Обслужено {covered} / {total} пар пунктов отправления и назначения, для которых можно проложить путь","경로를 계산할 수 있는 출발지·목적지 쌍 {total}개 중 {covered}개 충족","経路探索可能な出発地・目的地の組 {total} 件中、{covered} 件が対応済み","{covered} / {total} pares origem-destino roteáveis atendidos"],
    demandSplit: ["进入选线 {assessed} 趟，其中 {unserved} 趟所选线路尚未服务。","進入選線 {assessed} 趟，其中 {unserved} 趟所選路線尚未服務。","{assessed} trips entered route selection. These lines leave {unserved} of them unserved.","{assessed} Fahrten wurden für die Linienauswahl berücksichtigt. {unserved} davon werden von diesen Linien nicht abgedeckt.","В отборе маршрутов: {assessed} поездок. Эти линии оставляют {unserved} из них необслуженными.","노선 선택에 통행 {assessed}건을 반영했습니다. 이 노선망은 그중 {unserved}건을 지원하지 못합니다.","路線選択の計算対象は移動 {assessed} 件です。そのうち {unserved} 件が選択した路線では未対応です。","{assessed} viagens entraram na seleção. Estas linhas deixam {unserved} delas sem atendimento."],
    demandLoss: ["另有 {unmapped} 趟未进入选线，仍计入分母。未接入道路 {noAccess} · 同一路口 {sameNode} · 路网分离 {separate} · 行车不通 {noDrive} · 设置排除 {excluded}。","另有 {unmapped} 趟未進入選線，仍計入分母。未接入道路 {noAccess} · 同一路口 {sameNode} · 路網分離 {separate} · 行車不通 {noDrive} · 設定排除 {excluded}。","{unmapped} more trips did not enter route selection but still count in the total. Street access missing {noAccess} · same junction {sameNode} · separate networks {separate} · no driving path {noDrive} · excluded by settings {excluded}.","{unmapped} weitere Fahrten wurden nicht für die Linienauswahl berücksichtigt, zählen aber weiter zur Gesamtsumme. Straßenzugang fehlt {noAccess} · gleiche Kreuzung {sameNode} · getrennte Netze {separate} · kein Fahrweg {noDrive} · durch Einstellungen ausgeschlossen {excluded}.","Ещё {unmapped} поездок не вошли в отбор линий, но учитываются в общем числе. Нет доступа к дороге: {noAccess} · Один и тот же перекрёсток: {sameNode} · Раздельные сети: {separate} · Нет проезда: {noDrive} · Исключены настройками: {excluded}.","노선 선택에 반영되지 않은 통행 {unmapped}건도 분모에 포함됩니다. 도로 접근 불가 {noAccess} · 동일 교차로 {sameNode} · 도로망 분리 {separate} · 주행 불가 {noDrive} · 설정에 의해 제외 {excluded}.","さらに {unmapped} 件の移動が路線選択の対象外ですが、全移動数には含まれます。道路接続なし {noAccess} 件 · 同一交差点 {sameNode} 件 · 道路網の分離 {separate} 件 · 走行経路なし {noDrive} 件 · 設定で除外 {excluded} 件。","Outras {unmapped} viagens não entraram na seleção de linhas, mas continuam no total. Falta de acesso à via {noAccess} · Mesmo cruzamento {sameNode} · Redes separadas {separate} · Sem trajeto transitável {noDrive} · Excluídas pelas configurações {excluded}."],
    unmapped: ["另有 {count} 趟出行未能对应到公交路网，仍计入总数。","另有 {count} 趟出行無法對應至公車路網，仍計入總數。","{count} trips could not be matched to bus paths and are included in the total.","{count} Fahrten konnten dem für Busse befahrbaren Straßennetz nicht zugeordnet werden und sind in der Gesamtsumme enthalten.","{count} поездок не удалось сопоставить с автобусными маршрутами; они учтены в общей сумме.","{count}개 통행을 버스 경로에 연결하지 못했으나 총계에 포함됩니다.","{count} 件のトリップはバス経路に対応できませんでしたが、合計には含みます。","{count} viagens não puderam ser associadas a rotas de ônibus e estão incluídas no total."],
    routeName: ["{count} 号线","{count} 號線","Route {count}","Linie {count}","Маршрут {count}","{count}번 노선","{count} 号線","Linha {count}"],
    routeFacts: ["{stops} 次停靠 · 往返约 {cycle} 公里","{stops} 次停靠 · 往返約 {cycle} 公里","{stops} stops · approx. {cycle} km per loop","{stops} Halte · ca. {cycle} km pro Runde","{stops} остановок · ок. {cycle} км за круг","{stops}회 정차 · 왕복 약 {cycle}km","{stops} 回停車 · 1周あたり約 {cycle} km","{stops} paradas · cerca de {cycle} km por volta"],
    streetNames: ["途经道路","途經道路","Streets along the route","Straßen entlang der Route","Улицы на маршруте","경유 도로","経由道路","Vias ao longo da rota"],
    stopSequence: ["停靠顺序","停靠順序","Stop order","Haltestellenfolge","Порядок остановок","정류장 순서","停車順","Ordem das paradas"],
    unnamedStop: ["站位 {count}","站位 {count}","Stop {count}","Haltestelle {count}","Остановка {count}","정류장 {count}","停留所 {count}","Parada {count}"],
    longRoute: ["长距干线","長距幹線","Long trunk","Langstrecken-Hauptlinie","Длинная магистраль","장거리 간선","長距離幹線","Troncal longa"],
    trunkRoute: ["干线","幹線","Trunk","Hauptlinie","Магистраль","간선","幹線","Troncal"],
    feederRoute: ["支线","支線","Feeder","Zubringer","Подвозящая","지선","フィーダー","Alimentadora"],
    expressRoute: ["快线","快線","Express","Express","Экспресс","급행","急行","Expressa"],
    hubRoute: ["枢纽专线","接駁專線","Hub shuttle","Zubringer zum Verkehrsknoten","Маршрут к пересадочному узлу","거점 연결 노선","交通拠点への連絡路線","Linha de ligação a terminal"],
    hubChoices: ["指定专线终点","指定專線終點","Choose shuttle terminals","Endpunkte der Zubringer zu Verkehrsknoten wählen","Выбрать конечные пункты линий к транспортным узлам","셔틀 종점 선택","シャトル終点を選択","Escolher terminais das linhas de ligação"],
    hubIntro: ["可多选。按实测到发记录向不同方向规划专线，逐条决定是否采纳。终点在枢纽临街入口附近的路边。","可多選。依實測到發記錄往不同方向規劃專線，逐條決定是否採納。終點在樞紐臨街入口附近的路邊。","Choose one or more terminals. Observed journeys in different directions yield separate, optional shuttles, ending at a roadside stop near the hub entrance.","Wählen Sie einen oder mehrere Verkehrsknoten aus. Die erfassten Fahrten zu und von den Knoten in verschiedene Richtungen dienen zur Planung einzelner Zubringerlinien. Entscheiden Sie für jede Linie, ob sie erstellt werden soll. Ihr Endpunkt liegt an einer Haltestelle am Straßenrand nahe dem Eingang.","Выберите один или несколько транспортных узлов. По зафиксированным поездкам в разных направлениях будут предложены отдельные линии; каждая выбирается отдельно. Конечная остановка находится у дороги рядом со входом в узел.","종점을 여러 개 선택할 수 있습니다. 기록된 도착·출발 통행에 따라 방향별 연결 노선을 계획하고 노선별로 포함 여부를 선택합니다. 종점은 교통 거점의 도로변 출입구 근처에 위치합니다.","交通拠点を選びます。記録された移動の方向ごとに、入口付近のバス停を結ぶ連絡路線を提案します。採用する路線は個別に選べます。","Escolha um ou mais terminais. As viagens registradas de chegada e partida em diferentes direções geram linhas de ligação opcionais. Escolha quais criar. O ponto final fica na via, perto da entrada do terminal."],
    noHubs: ["当前没有识别到客运机场、港口或火车站。","目前沒有識別到客運機場、港口或火車站。","No passenger airports, ports, or train stations were found.","Keine Passagierflughäfen, Häfen oder Bahnhöfe gefunden.","Пассажирские аэропорты, порты или вокзалы не найдены.","여객 공항, 항구 또는 기차역을 찾지 못했습니다.","旅客空港、港、駅が見つかりませんでした。","Não foram encontrados aeroportos de passageiros, portos de passageiros ou estações de trem."],
    airport: ["机场","機場","Airport","Flughafen","Аэропорт","공항","空港","Aeroporto"],
    port: ["客运港口","客運港口","Passenger port","Passagierhafen","Пассажирский порт","여객 항구","旅客港","Terminal de passageiros"],
    rail: ["火车站","火車站","Train station","Bahnhof","Железнодорожная станция","철도역","鉄道駅","Estação de trem"],
    noObservedHubTrips: ["未采集到可用于规划的到发出行","未採集到可用於規劃的到發出行","No usable observed trips to or from this hub","Keine nutzbaren erfassten Fahrten zu oder von diesem Verkehrsknoten","Нет пригодных наблюдаемых поездок к этому узлу или от него","이 허브로 가거나 온 유용한 통행이 관찰되지 않았습니다","この交通拠点を出発地または目的地とする、路線計画に使える移動記録がありません","Nenhuma viagem registrada utilizável com origem ou destino neste terminal."],
    noHubRoadRoute: ["未找到可设站并往返的公交路线","未找到可設站並往返的公車路線","No usable round-trip route with bus stops","Keine nutzbare Hin- und Rückroute mit Haltestellen","Не найден подходящий маршрут туда и обратно с автобусными остановками","정류장이 있는 유용한 왕복 경로를 찾지 못했습니다","停留所を伴う有効な往復経路が見つかりません","Nenhuma rota de ida e volta utilizável com paradas"],
    hubGone: ["所选枢纽已无法使用","所選樞紐已無法使用","Selected hub is no longer available","Gewählter Verkehrsknoten nicht mehr verfügbar","Выбранный узел недоступен","선택한 허브를 더 이상 사용할 수 없습니다","選択したハブは利用できません","O terminal selecionado não está mais disponível."],
    hubSampleCount: ["另一端候选区域有 {count} 次到发出行记录","另一端候選區域有 {count} 次到發出行記錄","{count} observed trips in the opposite terminal catchment","{count} beobachtete Fahrten im Einzugsgebiet des gegenüberliegenden Endpunkts","Зафиксировано поездок к узлу или от него в районе предполагаемого другого конца линии: {count}","반대쪽 종점 권역에 관찰된 통행 {count}건","反対側の終点候補の周辺で {count} 件の発着移動を記録","{count} viagens de chegada ou partida registradas na região candidata da outra extremidade"],
    mapCaption: ["地图按公交路网绘制。已启用线路仍以游戏的实际行车路径为准。","地圖依公車路網繪製。已啟用路線仍以遊戲中的實際行車路徑為準。","The map shows planned road paths. Activated routes follow the game's verified paths.","Die Karte zeigt geplante Straßenwege. Aktivierte Routen folgen den vom Spiel verifizierten Wegen.","Карта показывает планируемые пути. Активированные маршруты следуют проверенным игрой путям.","지도는 계획된 도로 경로를 보여줍니다. 활성화된 노선은 게임에서 검증된 경로를 따릅니다.","地図は計画上の走行経路を示します。運行を開始した路線はゲームが確認した実際の走行経路に従います。","O mapa mostra caminhos planejados. Rotas ativadas seguem os caminhos verificados pelo jogo."],
    coveredOrigins: ["已覆盖出行起点","已涵蓋出行起點","Served trip origins","Bediente Fahrtursprünge","Обслуженные пункты отправления","수요가 충족된 통행 출발지","バスで行ける移動の出発地","Origens atendidas"],
    missedOrigins: ["未覆盖出行起点","未涵蓋出行起點","Unserved trip origins","Unbediente Fahrtursprünge","Необслуженные пункты отправления","버스로 갈 수 없는 통행의 출발지","未対応の移動の出発地","Origens não atendidas"],
    originLegend: ["有实测时显示实测出行，否则显示估算需求。","有實測時顯示實測出行，否則顯示估算需求。","Origins represent recorded trips when available, otherwise estimated demand.","Ursprünge zeigen aufgezeichnete Fahrten, falls vorhanden, sonst geschätzten Bedarf.","Пункты отправления показывают записанные поездки, если есть, иначе оценённый спрос.","출발지는 기록된 통행이 있으면 이를, 없으면 추정 수요를 표시합니다.","出発地の点は、記録があれば実際の移動、記録がなければ推定需要を表します。","As origens mostram viagens registradas quando disponíveis; caso contrário, demanda estimada."],
    showAllRoutes: ["显示全部线路","顯示全部路線","Show all routes","Alle Routen anzeigen","Показать все маршруты","모든 노선 표시","全路線を表示","Mostrar todas as rotas"],
    followCamera: ["跟随游戏朝向","跟隨遊戲朝向","Match camera","Kamera übernehmen","Следовать за ориентацией камеры","카메라 맞춤","カメラに合わせる","Igual à câmera"],
    mapReset: ["重置视角","重設視角","Reset view","Ansicht zurücksetzen","Сбросить вид","보기 초기화","表示をリセット","Redefinir visualização"],
    mapZoomIn: ["放大地图","放大地圖","Zoom in","Vergrößern","Приблизить","확대","拡大","Aproximar"],
    mapZoomOut: ["缩小地图","縮小地圖","Zoom out","Verkleinern","Отдалить","축소","縮小","Reduzir zoom"],
    mapLabel: ["公交路网和出行起点地图","公車路網與出行起點地圖","Bus network and trip origins map","Karte von Busnetz und Fahrtursprüngen","Карта автобусной сети и пунктов отправления","버스 노선망 및 통행 출발지 지도","バスネットワークと出発地の地図","Mapa da rede de ônibus e origens de viagem"],
    mapUnavailable: ["当前游戏界面无法绘制地图。可在右侧查看线路、覆盖和站序。","目前遊戲介面無法繪製地圖。可在右側查看路線、涵蓋與站序。","The map is unavailable. Route, coverage and stop details are shown on the right.","Die Karte ist nicht verfügbar. Routen-, Abdeckungs- und Haltestellendetails stehen rechts.","Карта недоступна. Маршруты, охват и остановки — справа.","지도를 표시할 수 없습니다. 오른쪽에서 노선, 수요 충족률 및 정차 순서를 확인하세요.","地図を表示できません。路線、カバレッジ、停留所の詳細は右側に表示されます。","O mapa não está disponível. Rotas, cobertura e paradas aparecem à direita."],
    moreSettings: ["规划设置","規劃設定","Planning settings","Planungseinstellungen","Настройки планирования","계획 설정","計画設定","Configurações de planejamento"],
    demandProgress: ["已检查 {checked} / {total} 对道路起终点。同起点、同终点的出行合并查路，覆盖按趟数计算。","已檢查 {checked} / {total} 對道路起終點。同起點、同終點的出行合併查路，涵蓋按趟數計算。","Checked {checked} of {total} street pairs. Trips with the same endpoints share a path lookup and count individually toward coverage.","{checked} von {total} Straßenpaaren geprüft. Fahrten mit gleichen Endpunkten teilen sich eine Wegabfrage und zählen einzeln zur Abdeckung.","Проверено {checked} из {total} пар пунктов отправления и назначения на дорогах. Поездки с совпадающими пунктами имеют общий расчёт пути, но при расчёте охвата учитываются по отдельности.","도로상의 출발지·목적지 쌍 {total}개 중 {checked}개를 확인했습니다. 출발지와 목적지가 같은 통행은 경로를 한 번만 검색하되 수요 충족률은 개별 통행 건수로 계산합니다.","道路ペア {checked} / {total} 件を確認済み。同じ発着点のトリップは経路探索を共有し、カバレッジには個別に計上します。","Verificados {checked} de {total} pares de origem e destino na rede viária. Viagens com os mesmos pontos de partida e chegada compartilham um cálculo de trajeto e contam individualmente na cobertura."],
    details: ["结果明细","結果明細","Details","Details","Подробности","세부 정보","詳細","Detalhes"],
    cleanup: ["清理","清理","Cleanup","Aufräumen","Очистка","정리","クリーンアップ","Limpeza"],
    noneYet: ["先运行一次规划，这里会显示覆盖结果。","先執行一次規劃，這裡會顯示涵蓋結果。","Run the planner to see coverage here.","Planer ausführen, um hier die Abdeckung zu sehen.","Запустите планировщик, чтобы увидеть охват.","노선망을 한 번 계획하면 여기에 수요 충족률이 표시됩니다.","プランナーを実行するとここにカバレッジが表示されます。","Execute o planejador para ver a cobertura aqui."],
    travelDetails: ["出行和覆盖","出行與涵蓋","Trips and coverage","Fahrten und Abdeckung","Поездки и охват","통행 및 수요 충족률","移動の記録とカバー範囲","Viagens e cobertura"],
    serviceDetails: ["目标和用车","目標與用車","Targets and vehicles","Ziele und Fahrzeuge","Цели и транспорт","목표 및 차량","目標と車両","Metas e veículos"],
    observedCounts: ["共采到 {observed} 趟出行。所选线路预计可覆盖 {served} 趟，仍有 {unserved} 趟未覆盖。","共記錄 {observed} 趟出行。所選路線預計可涵蓋 {served} 趟，仍有 {unserved} 趟未涵蓋。","{observed} trips recorded. The selected routes are estimated to cover {served} trips, leaving {unserved} unserved.","{observed} Fahrten wurden erfasst. Die gewählten Linien decken voraussichtlich {served} Fahrten ab. {unserved} bleiben ohne Verbindung.","Записано поездок: {observed}. По оценке выбранные линии покрывают {served} поездок. Без обслуживания остаются {unserved}.","통행 {observed}건을 기록했습니다. 선택한 노선으로 {served}건의 수요를 충족할 것으로 예상되며 {unserved}건은 충족하지 못합니다.","記録された移動は {observed} 件です。選んだ路線で {served} 件に対応できる見込みで、{unserved} 件は未対応です。","Foram registradas {observed} viagens. Estima-se que as linhas selecionadas atendam {served}, deixando {unserved} sem atendimento."],
    observedExplained: ["开头和结尾都能步行接到公交站，且同一条线可直达，才计入覆盖。数据来自出行请求。","起終點都能步行接到公車站，且同一條路線可以直達，才計入涵蓋。資料來自出行請求。","A trip counts as covered when both ends can reach stops on one direct line. The data comes from trip requests.","Eine Fahrt zählt, wenn beide Endpunkte zu Fuß an eine direkte Linie angebunden sind. Grundlage sind Fahrtanfragen.","Поездка считается охваченной, если оба её конца доступны пешком от остановок одной прямой автобусной линии. Источник данных — запросы поездок.","출발지와 목적지에서 각각 정류장까지 걸을 수 있고 한 노선으로 직통 이동할 수 있을 때 통행 수요가 충족된 것으로 계산합니다. 데이터는 통행 요청을 바탕으로 합니다.","両端から同じ直通路線の停留所に歩ける移動を集計します。データは移動リクエストに基づきます。","Uma viagem conta como coberta se sua origem e seu destino tiverem acesso a pé a pontos de uma mesma linha direta. Os dados vêm de solicitações de viagem."],
    observedExcluded: ["有 {unrouted} 趟未能匹配线路，例如道路接入失败、两端接到同一节点，或设置排除了该出行类型。它们仍计入总出行量。","有 {unrouted} 趟未能配對路線，例如無法接入道路、起訖點接到同一節點，或設定排除了該出行類型。這些出行仍計入總量。","{unrouted} trips could not be matched to routes, for example because there was no road access, both ends mapped to the same road node, or the settings excluded that trip purpose. These trips still count toward total demand.","Für {unrouted} Fahrten wurde keine Linie ermittelt, etwa wegen fehlender Straßenanbindung, desselben Straßenknotens für Start und Ziel oder eines ausgeschlossenen Fahrtzwecks. Sie zählen weiterhin zur Gesamtnachfrage.","Не удалось сопоставить с линиями {unrouted} поездок: например, из-за отсутствия доступа к дороге, совпадения дорожного узла у начала и конца или исключения цели поездки настройками. Эти поездки по-прежнему входят в общее число поездок.","도로에 접근할 수 없거나 출발지와 목적지가 같은 도로 지점에 연결되었거나 설정에서 해당 통행 목적을 제외해 통행 {unrouted}건을 노선에 연결하지 못했습니다. 이 통행도 전체 수요에 포함됩니다.","道路に接続できない、出発地と目的地が同じ道路ノードに接続される、設定で移動目的が除外されているなどの理由で、{unrouted} 件の移動に路線を対応付けられませんでした。総需要には含まれます。","Não foi possível associar {unrouted} viagens a linhas, por exemplo, por falta de acesso viário, por origem e destino usarem o mesmo nó da via ou pela exclusão do motivo da viagem nas configurações. Essas viagens continuam na demanda total."],
    weightedCounts: ["综合需求覆盖 {weighted}%。综合需求把实测出行与通勤估算按你设的偏好合在一起。","綜合需求涵蓋 {weighted}%。綜合需求把實測出行與通勤估算依你設定的偏好合在一起。","Weighted demand coverage is {weighted}%. Your preferences mix observed trips and estimated commutes.","Gewichtete Bedarfsabdeckung {weighted}%. Deine Prioritäten mischen aufgezeichnete Fahrten und geschätzte Pendelwege.","Взвешенный охват спроса — {weighted}%. Ваши приоритеты смешивают записанные поездки и оценённые поездки на работу.","가중 수요 충족률은 {weighted}%입니다. 설정한 우선순위에 따라 기록된 통행과 추정 통근·통학 수요를 함께 반영합니다.","需要の重み付きカバー率は {weighted}% です。設定した優先度に従って、記録された移動と推定した通勤・通学需要を組み合わせます。","A cobertura ponderada da demanda é {weighted}%. Suas prioridades combinam viagens observadas e deslocamentos estimados."],
    targetExplanation: ["自动选线目标是 {target}%。除全城比例外，还会检查主要道路连通片各自是否达标。","自動選線目標是 {target}%。除了全城比例，也會檢查主要道路連通區各自是否達標。","Automatic planning aims for {target}%. It also checks coverage within each major connected road area.","Die automatische Planung zielt auf {target}%. Sie prüft die Abdeckung auch in jedem großen zusammenhängenden Straßengebiet.","Автопланирование нацелено на {target}%. Оно также проверяет охват в каждой крупной связной дорожной зоне.","자동 노선 계획의 목표는 {target}%입니다. 도시 전체 충족률뿐 아니라 주요 도로 연결 권역마다 목표 충족 여부도 확인합니다.","自動計画は {target}% を目標とします。主要な連結道路エリアごとのカバレッジも確認します。","O planejamento automático visa {target}%. Também verifica a cobertura em cada grande área viária conectada."],
    noTarget: ["自动选线未设最低覆盖百分比；仍会检查实际能否行车。","自動選線未設最低涵蓋百分比；仍會檢查實際能否行車。","Automatic planning has no percentage threshold. Native route verification still applies.","Für die automatische Planung gibt es keine Mindestquote. Das Spiel prüft die Fahrwege weiterhin.","У автопланирования нет порога в процентах. Проверка маршрутов игрой по-прежнему действует.","자동 계획에는 최소 비율 기준이 없습니다. 게임의 경로 검증은 그대로 적용됩니다.","自動計画には最低割合の基準がありません。ゲームの経路検証は引き続き適用されます。","O planejamento automático não exige uma porcentagem mínima de cobertura. A verificação de trajetos pelo jogo continua."],
    customCountExplanation: ["指定条数模式按能新增覆盖的需求排序，从通过游戏寻路的线路里选取。覆盖目标不限制这次启用。","指定條數模式依能新增涵蓋的需求排序，從通過遊戲尋路的路線選取。涵蓋目標不限制這次啟用。","With a specific route count, verified lines are ranked by how much extra demand they serve. The automatic coverage threshold does not gate activation.","Bei fester Routenzahl werden verifizierte Linien nach zusätzlich bedientem Bedarf geordnet. Der automatische Abdeckungsschwellenwert sperrt die Aktivierung nicht.","При заданном числе маршрутов проверенные линии ранжируются по дополнительно обслуженному спросу. Порог охвата не блокирует активацию.","노선 수를 직접 지정하면 게임의 경로 검증을 통과한 노선 중 추가로 충족하는 수요가 큰 순서로 선택합니다. 자동 수요 충족률 목표는 이번 노선 활성화를 제한하지 않습니다.","路線数を指定すると、経路確認を通過した候補を、新たに対応できる移動が多い順に並べます。自動計画のカバー率基準を下回っていても作成できます。","Com uma quantidade fixa, as linhas verificadas são ranqueadas pela demanda adicional atendida. O limite automático de cobertura não bloqueia a ativação."],
    componentCounts: ["主要道路连通片有 {components} 个，{below} 个低于目标。一个连通片就是公交车能沿道路互相到达的一片区域。","主要道路連通區有 {components} 個，{below} 個低於目標。連通區指公車能沿道路互相到達的一片區域。","{below} of {components} major road areas miss the target. Roads in a connected area can be reached by bus without leaving that network.","{below} von {components} großen Straßengebieten verfehlen das Ziel. Innerhalb eines zusammenhängenden Gebiets sind die Straßen mit dem Bus erreichbar, ohne das Straßennetz zu verlassen.","{below} из {components} крупных связанных дорожных зон не достигают цели. В пределах одной связанной зоны дороги доступны друг от друга на автобусе без выезда за пределы этой сети.","주요 도로 권역 {components}개 중 {below}개가 목표에 미달합니다. 연결된 권역은 네트워크를 벗어나지 않고 버스로 이동할 수 있는 지역입니다.","主要道路エリア {components} 件のうち {below} 件が目標未達です。連結エリアはネットワークを離れずにバスで移動できる範囲です。","{below} de {components} grandes áreas viárias ficam abaixo da meta. Uma área conectada pode ser percorrida de ônibus sem sair da rede."],
    fleetExplanation: ["高峰需求约 {count} 辆车。这是按行车时间和班次估算的需求，实际派车由游戏处理。","尖峰需求約 {count} 輛。這是依行車時間與班次估算的需求，實際派車由遊戲處理。","Estimated peak demand is {count} buses, based on travel time and proposed frequency. The game handles dispatch.","Geschätzter Spitzenbedarf: {count} Busse, basierend auf Fahrzeit und geplanter Taktung. Der Einsatz obliegt dem Spiel.","Оценка пикового спроса — {count} автобусов, исходя из времени в пути и предлагаемого интервала. Выпуск выполняет игра.","예상 피크 수요는 {count}대입니다. 이동 시간과 제안 배차 간격을 기준으로 하며 배차는 게임이 처리합니다.","ピーク需要は約 {count} 台です。走行時間と提案頻度に基づく推定で、配車はゲームが処理します。","A demanda de pico estimada é {count} ônibus, com base no tempo de viagem e na frequência proposta. O jogo cuida do despacho."],
    remove: ["移除生成线路","移除已產生路線","Remove generated routes","Generierte Routen entfernen","Удалить сгенерированные маршруты","생성된 노선 제거","生成路線を削除","Remover rotas geradas"],
    confirmRemove: ["确认移除","確認移除","Confirm removal","Entfernung bestätigen","Подтвердить удаление","제거 확인","削除を確認","Confirmar remoção"],
    keepRoutes: ["保留线路","保留路線","Keep routes","Routen behalten","Оставить маршруты","노선 유지","路線を維持","Manter rotas"],
    removeDescription: ["只删除本模组生成且未受保护的线路，公交站会保留。","只刪除本模組建立且未受保護的路線，公車站會保留。","Only lines generated by this mod that are not protected are removed. Bus stops stay on the map.","Nur vom Mod erstellte, ungeschützte Linien werden entfernt. Die Bushaltestellen bleiben auf der Karte.","Удаляются только незащищённые линии, созданные этим модом. Автобусные остановки остаются на карте.","이 모드가 생성한 노선 중 보호되지 않은 노선만 삭제합니다. 버스 정류장은 지도에 남습니다.","この MOD が作成した路線のうち、保護されていないものだけを削除します。バス停は地図に残ります。","Remove apenas as linhas não protegidas que este mod criou. Os pontos de ônibus permanecem no mapa."],
    clearStops: ["删除全市路边公交站","刪除全市路邊公車站","Delete all roadside bus stops","Alle Bushaltestellen am Straßenrand in der Stadt löschen","Удалить все уличные автобусные остановки","시 전체 도로변 버스 정류장 삭제","街全体の路上バス停を削除","Excluir todos os pontos de ônibus nas vias"],
    confirmClearStops: ["确认删除公交站","確認刪除公車站","Confirm deletion of roadside bus stops","Löschen der Bushaltestellen bestätigen","Подтвердить удаление уличных автобусных остановок","도로변 버스 정류장 삭제 확인","路上バス停の削除を確定","Confirmar exclusão dos pontos de ônibus"],
    clearStopsDescription: ["永久删除全市路边公交站，包括手动放置的站点。现有线路可能失去停靠点。总站、车库和站内站点会保留。","永久刪除全市路邊公車站，包括手動設置的站點。現有路線可能失去停靠點。客運站、車庫及站內停靠點會保留。","Permanently deletes roadside bus stops, including manually placed stops. Existing lines may lose stops. Terminals, depots and stops inside stations are preserved.","Löscht alle Bushaltestellen am Straßenrand in der Stadt endgültig, auch wenn sie manuell gesetzt wurden. Bestehende Linien können Halte verlieren. Busbahnhöfe, Depots und Haltestellen innerhalb von Stationen bleiben erhalten.","Безвозвратно удаляет все придорожные автобусные остановки города, в том числе установленные вручную. Действующие линии могут потерять остановки. Автовокзалы, автобусные парки и остановки внутри станций сохраняются.","직접 설치한 정류장까지 포함하여 도시의 모든 도로변 버스 정류장을 영구 삭제합니다. 기존 노선은 정차 지점을 잃을 수 있습니다. 터미널, 차고지 및 역 내부 정류장은 유지됩니다.","手動で設置したものも含め、路上のバス停を完全に削除します。既存路線が停車先を失う場合があります。ターミナル、車庫、駅構内の停留所は残ります。","Exclui permanentemente todos os pontos de ônibus à beira das vias da cidade, inclusive os instalados manualmente. As linhas existentes podem perder paradas. Terminais, garagens e pontos dentro de estações são preservados."],
    stopsRemovedResult: ["已提交删除 {count} 个路边公交站。","已提交刪除 {count} 個路邊公車站。","{count} roadside bus stops marked for removal.","{count} Bushaltestellen am Straßenrand zum Löschen markiert.","Отмечено к удалению придорожных автобусных остановок: {count}.","도로변 버스 정류장 {count}곳을 삭제 대상으로 지정했습니다.","路上バス停 {count} か所を削除対象にしました。","{count} pontos de ônibus nas vias foram marcados para exclusão."],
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
    leisureTrips: ["休闲与观光","休閒與觀光","Leisure and sightseeing","Freizeit und Sightseeing","Отдых и осмотр достопримечательностей","여가 및 관광","レジャー・観光","Lazer e turismo"],
    homeTrips: ["回家","回家","Going home","Heimweg","Домой","귀가","帰宅","Para casa"],
    lower: ["次要","次要","Lower","Niedriger","Ниже","낮음","低","Menor"],
    normal: ["普通","一般","Normal","Normal","Обычный","보통","標準","Normal"],
    higher: ["优先","優先","Higher","Höher","Выше","높음","高","Maior"],
    excludedSetting: ["已排除","已排除","Excluded","Ausgeschlossen","Исключено","제외됨","除外","Excluída"],
    customSetting: ["自定义","自訂","Custom","Benutzerdefiniert","Другое","사용자 지정","カスタム","Personalizado"],
    advancedSettings: ["高级设置","進階設定","Advanced settings","Erweiterte Einstellungen","Расширенные настройки","고급 설정","詳細設定","Configurações avançadas"],
    shortWalk: ["短距离","短距離","Short","Kurz","Короткое расстояние","짧게","短め","Curto"],
    normalWalk: ["适中","適中","Moderate","Mittel","Среднее расстояние","보통","標準","Moderado"],
    longWalk: ["长距离","長距離","Long","Lang","Длинное расстояние","길게","長め","Longo"],
    distanceMeters: ["沿步行路网最多 {count} 米","沿步行路網最多 {count} 公尺","Up to {count} m on walking paths","Bis zu {count} m auf Fußwegen","До {count} м по пешеходным путям","도보 경로 기준 최대 {count} m","歩行経路で最大 {count} m","Até {count} m a pé"],
    closerStops: ["较密","較密","Closer","Näher","Ближе","가깝게","密","Mais próximas"],
    balancedStops: ["适中","適中","Moderate","Mittel","Средне","보통","標準","Moderado"],
    fartherStops: ["较疏","較疏","Farther apart","Weiter entfernt","Дальше","멀게","疎","Mais distantes"],
    estimatesFirst: ["偏重通勤估算","偏重通勤估算","Favor estimates","Schätzungen bevorzugen","Приоритет оценок","추정 우선","推定を優先","Favorecer estimativas"],
    mixedDemand: ["两者兼顾","兩者兼顧","Balance both","Beides ausgleichen","Баланс обоих","둘 다 균형","両方を均衡","Equilibrar ambos"],
    observationsFirst: ["偏重实测出行","偏重實測出行","Favor observations","Beobachtungen bevorzugen","Приоритет наблюдений","관찰 우선","観測を優先","Favorecer observações"],
    enabled: ["开","開","On","Ein","Вкл.","켜짐","オン","Ligado"],
    disabled: ["关","關","Off","Aus","Выкл.","꺼짐","オフ","Desligado"],
    JobWeight: ["通勤估算权重","通勤估算權重","Work commute priority","Gewichtung geschätzter Arbeitswege","Вес расчётных поездок на работу","추정 통근 수요 가중치","通勤需要の推計の重み","Peso das viagens estimadas ao trabalho"],
    SchoolWeight: ["上学估算权重","上學估算權重","School commute priority","Gewichtung geschätzter Schulwege","Вес расчётных поездок на учёбу","추정 통학 수요 가중치","通学需要の推計の重み","Peso das viagens estimadas para estudo"],
    ObservedShare: ["实测需求比重（%）","實測需求比重（%）","Observed demand share (%)","Anteil erfasster Fahrten (%)","Доля спроса по записям о поездках (%)","실측 수요 비중 (%)","実測需要の割合（%）","Participação da demanda registrada (%)"],
    StopSpacingMeters: ["基准站距（米）","基準站距（公尺）","Base stop spacing (m)","Grundabstand zwischen Haltestellen (m)","Базовое расстояние между остановками (м)","기준 정류장 간격(m)","バス停の基準間隔（m）","Distância base entre pontos de ônibus (m)"],
    SpacingSpread: ["站距拉伸幅度","站距拉伸幅度","Spacing spread","Anpassung des Haltestellenabstands","Изменение расстояния между остановками","정류장 간격 조정 폭","バス停間隔の調整幅","Variação da distância entre pontos"],
    StopReachMeters: ["到站步行距离（米）","到站步行距離（公尺）","Walk to stops (m)","Fußweg zur Haltestelle (m)","Пеший путь до остановки (м)","정류장까지 걷는 거리(m)","バス停までの徒歩距離（m）","Caminhada até o ponto de ônibus (m)"],
    TransferSnapMeters: ["换乘站台共用距离（米）","共用停靠站的距離（公尺）","Shared stop range (m)","Abstand für gemeinsame Umstiegshaltestellen (m)","Расстояние для общей остановки при пересадке (м)","환승 정류장 공유 거리(m)","乗り継ぎ時にバス停を共用する距離（m）","Distância para compartilhar pontos de baldeação (m)"],
    TransferWalkMeters: ["换乘步行距离（米）","轉乘步行距離（公尺）","Transfer walk (m)","Fußweg beim Umstieg (m)","Пеший путь при пересадке (м)","환승 도보 거리(m)","乗り継ぎの徒歩距離（m）","Caminhada na baldeação (m)"],
    MinStopsPerLine: ["单线最少站点","單線最少站點","Minimum stops per route","Mindestzahl der Halte je Linie","Минимум остановок на линии","노선당 최소 정차 횟수","路線ごとの最少停車数","Mínimo de paradas por linha"],
    MaxStopsPerLine: ["单线最多站点","單線最多站點","Maximum stops per route","Höchstzahl der Halte je Linie","Максимум остановок на линии","노선당 최대 정차 횟수","路線ごとの最多停車数","Máximo de paradas por linha"],
    MaxBackboneLines: ["每批干线数","每批幹線數","Trunks per batch","Hauptlinien pro Durchgang","Магистральных линий за один расчёт","회당 간선 수","1回あたりの幹線数","Linhas troncais por lote"],
    MaxFeederLines: ["每批支线数","每批支線數","Feeders per batch","Zubringerlinien pro Durchgang","Подвозящих линий за один расчёт","회당 지선 수","1回あたりの支線数","Linhas alimentadoras por lote"],
    MaxExpressLines: ["每批快线数","每批快線數","Express routes per batch","Expresslinien pro Durchgang","Экспресс-линий за один расчёт","회당 급행 노선 수","1回あたりの急行路線数","Linhas expressas por lote"],
    BuildFeederLines: ["生成支线","生成支線","Build feeder routes","Zubringerlinien erstellen","Создавать подвозящие линии","지선 생성","支線を作成","Criar linhas alimentadoras"],
    ConnectTransitHubs: ["接驳其他交通枢纽","接駁其他交通樞紐","Connect transit hubs","Weitere Verkehrsknoten anbinden","Связать с другими транспортными узлами","다른 교통 거점 연결","他の交通拠点に接続","Conectar outros terminais de transporte"],
    MaxDetourRatio: ["最大绕行倍数","最大繞行倍數","Maximum detour ratio","Maximaler Umwegfaktor","Максимальный коэффициент объезда","최대 우회 배율","迂回倍率の上限","Fator máximo de desvio"],
    MaxRouteOverlap: ["线路重叠上限","路線重疊上限","Route overlap limit","Maximale Linienüberschneidung","Предел совпадения линий","노선 중복 한도","路線の重複上限","Limite de sobreposição de linhas"],
    TicketPrice: ["票价","票價","Fare","Fahrpreis","Тариф","운임","運賃","Preço da tarifa"],
    TimeOfDayFleet: ["分昼夜配车","分晝夜配車","Day and night service","Buszuteilung nach Tageszeit","Раздельный выпуск днём и ночью","주간·야간 구분 배차","昼夜別に配車","Frota diurna e noturna"],
    TargetWaitFactor: ["目标候车时间系数","目標候車時間係數","Target wait factor","Faktor für die Zielwartezeit","Коэффициент целевого времени ожидания","목표 대기 시간 계수","目標待ち時間の係数","Fator do tempo de espera desejado"],
    saveDraft: ["保存参数","儲存設定","Save settings","Speichern","Сохранить","저장","保存","Salvar"],
    discardDraft: ["放弃改动","放棄改動","Discard","Verwerfen","Отменить","변경 취소","変更を破棄","Descartar"],
    unsaved: ["{count} 项待保存。保存将清空旧预览，现有线路保持不变。","{count} 項待儲存。儲存將清空舊預覽，現有路線保持不變。","{count} pending. Saving clears the preview and keeps existing routes.","{count} Änderungen offen. Speichern löscht die Vorschau, bestehende Linien bleiben.","Несохранённых изменений: {count}. Сохранение очистит предпросмотр и оставит действующие линии.","저장하지 않은 변경 {count}건이 있습니다. 저장하면 미리보기를 지우고 기존 노선은 유지합니다.","未保存の変更が {count} 件あります。保存するとプレビューが消え、既存路線は残ります。","{count} alterações pendentes. Salvar limpa a prévia e mantém as linhas existentes."],
    draftHint: ["参数仅保存到本城，恢复时沿用游戏选项中的全局设置。保存后请重新计算。","這些設定只存到目前的城市。還原後會沿用遊戲中的共用設定。儲存後請重新計算預覽。","Save for this city only. Reset restores the global game settings. Recalculate after saving.","Die Einstellungen gelten nur für diese Stadt. Beim Zurücksetzen werden die globalen Spieloptionen übernommen. Berechnen Sie die Vorschau nach dem Speichern neu.","Настройки сохраняются только для этого города. Сброс вернёт общие настройки игры. После сохранения пересчитайте предпросмотр.","이 도시에만 저장됩니다. 초기화하면 게임의 전체 설정을 사용합니다. 저장한 후 미리보기를 다시 계산하세요.","この街だけに設定を保存します。リセットするとゲーム全体の設定に戻ります。保存後にプレビューを再計算してください。","As configurações valem só para esta cidade. Redefinir restaura as opções globais do jogo. Recalcule a prévia após salvar."],
    planPending: ["规划设置有未保存改动","規劃設定有未儲存改動","Unsaved planning settings","Ungespeicherte Änderungen an den Planungseinstellungen","Несохраненные настройки планирования","저장되지 않은 계획 설정","未保存の計画設定","Configurações de planejamento não salvas"],
    previewScope: ["本批线路","本批路線","Selection","Linien dieser Auswahl","Линии в этой группе","이번 노선 목록","今回の路線","Linhas deste grupo"],
    comparison: ["全市直达覆盖对比","全市直達涵蓋比較","Citywide direct coverage","Direktabdeckung der Stadt","Прямое покрытие в городе","도시 전체 직통 수요 충족률 비교","全市の直通カバー率","Cobertura direta na cidade"],
    oldNet: ["现有","現有","Current","Bisher","Сейчас","현재","現在","Atual"],
    newNet: ["调整后","調整後","After","Danach","После изменений","변경 후","変更後","Após a mudança"],
    delta: ["新增 {gained} 趟  ·  失去 {lost} 趟","新增 {gained} 趟  ·  失去 {lost} 趟","Gain {gained} trips  ·  Lose {lost} trips","{gained} Fahrten gewonnen · {lost} Fahrten verloren","Дополнительно охвачено поездок: {gained} · Утрачивают охват: {lost}","새로 충족 {gained}건 · 충족되지 않게 되는 통행 {lost}건","追加 {gained} 件 · 減少 {lost} 件","Ganha {gained} viagens · Perde {lost} viagens"],
    baseline: ["已计入 {baselineLines} 条现有公交，调整后保留 {retainedLines} 条，另有 {baselineSkipped} 条停运或无法评估。","已計入 {baselineLines} 條現有公車，調整後保留 {retainedLines} 條，另有 {baselineSkipped} 條停運或無法評估。","{baselineLines} existing routes assessed, {retainedLines} retained. {baselineSkipped} inactive or unassessed.","Geprüfte Buslinien {baselineLines} · Davon beibehalten {retainedLines} · Außer Betrieb oder nicht bewertet {baselineSkipped}","Учтено линий {baselineLines} · Сохранится {retainedLines} · Не работают или не оценены {baselineSkipped}","기존 버스 노선 {baselineLines}개 평가 · 변경 후 {retainedLines}개 유지 · 운행 중지 또는 평가 불가 {baselineSkipped}개","既存路線 {baselineLines}本を評価・変更後も維持 {retainedLines}本・運休中または評価不能 {baselineSkipped}本","Linhas avaliadas {baselineLines} · Mantidas {retainedLines} · Inativas ou não avaliadas {baselineSkipped}"],
    duplicated: ["{duplicated} 条与保留线路相似，可在列表核对。","{duplicated} 條與保留路線相似，可在列表核對。","{duplicated} may duplicate retained routes. Check the list.","{duplicated} Linien könnten bereits beibehaltene Linien duplizieren. Prüfen Sie die Liste.","Возможно совпадение с сохраняемыми линиями: {duplicated}. Проверьте список.","{duplicated}개 후보 노선이 유지되는 기존 노선과 중복될 수 있습니다. 목록을 확인하세요.","{duplicated} 本の路線が維持する既存路線と重複している可能性があります。一覧で確認してください。","{duplicated} linhas podem duplicar linhas mantidas. Confira na lista."],
    duplicate: ["可能重复","可能重複","Possible overlap","Mögliches Duplikat","Возможное совпадение","중복 가능성","重複の可能性","Possível duplicação"],
    contribution: ["移除此线预计少覆盖 {unique} 趟，综合覆盖下降 {weighted} 个百分点。","移除此線預計少涵蓋 {unique} 趟，綜合涵蓋下降 {weighted} 個百分點。","Removing this line loses {unique} trips and {weighted} weighted percentage points.","Ohne diese Linie gehen voraussichtlich {unique} Fahrten und {weighted} gewichtete Prozentpunkte verloren.","При исключении этой линии ожидаемый охват уменьшится на {unique} поездок, а взвешенный охват — на {weighted} п. п.","이 노선을 제외하면 충족되는 통행이 {unique}건 줄고 가중 수요 충족률이 {weighted}%p 낮아질 것으로 예상됩니다.","この路線を外すと、対応できる移動が推計 {unique} 件減り、重み付きカバー率が {weighted} ポイント下がります。","Sem esta linha, a rede deixaria de atender {unique} viagens e perderia {weighted} pontos percentuais de cobertura ponderada."],
    contributionsHint: ["独有趟数是取消该线后失去直达服务的预计出行。", "獨有趟數是取消該路線後失去直達服務的預估旅次。", "Unique trips would lose direct service if this line were removed.", "Einzigartige Fahrten verlieren ohne diese Linie ihre Direktverbindung.", "Уникальные поездки потеряли бы прямой маршрут без этой линии.", "고유 통행은 해당 노선을 제외하면 직행 서비스를 잃는 통행입니다.", "この路線を外すと直通手段を失うと見込まれる移動です。", "Viagens exclusivas perderiam a opção direta sem esta linha."],
    existingRoutes: ["现有公交","現有公車","Existing bus routes","Bestehende Buslinien","Существующие автобусные линии","기존 버스 노선","既存のバス路線","Linhas de ônibus existentes"],
    existingMapHint: ["紫色为现有公交站序连线，仅示意停靠顺序。","紫色為現有公車站序連線，僅示意停靠順序。","Purple connects existing stops in order. It does not trace driven paths.","Die violette Linie verbindet vorhandene Haltestellen in ihrer Reihenfolge. Der tatsächliche Fahrweg kann davon abweichen.","Фиолетовая линия соединяет существующие остановки в порядке их прохождения. Реальный путь автобуса может отличаться.","보라색 선은 기존 정류장을 정차 순서대로 연결합니다. 버스가 실제로 다니는 경로와는 다를 수 있습니다.","紫色の線は既存の停留所を停車順につないでいます。実際の走行経路とは異なる場合があります。","A linha roxa liga os pontos existentes na ordem de parada. O caminho mostrado pode diferir do trajeto dos ônibus."],
    destinations: ["目的地","目的地","Destinations","Reiseziele","Пункты назначения","목적지","目的地","Destinos"],
    estimated: ["通勤估算","通勤估算","Estimates","Schätzungen","Оценки","추정 통행","推定した移動","Estimativas"],
    pointCounts: ["此处起点  ·  已覆盖 {served}  ·  未覆盖 {missed}","此處起點  ·  已涵蓋 {served}  ·  未涵蓋 {missed}","Origins here  ·  Served {served}  ·  Missed {missed}","Fahrten ab hier · Abgedeckt {served} · Ohne Verbindung {missed}","Поездки отсюда · Охвачено {served} · Без сообщения {missed}","이곳에서 출발 · 충족 {served}건 · 미충족 {missed}건","ここから出発・対応済み {served}件・未対応 {missed}件","Viagens a partir daqui · Atendidas {served} · Sem cobertura {missed}"],
    routeSearch: ["搜索线路编号、站点或道路","搜尋路線編號、停靠站或道路","Search by line number, stop or street","Nach Liniennummer, Haltestelle oder Straße suchen","Поиск по номеру линии, остановке или улице","노선 번호, 정류장 또는 도로 검색","路線番号、停留所、道路名で検索","Buscar por número da linha, ponto ou rua"],
    noMatches: ["没有匹配线路","沒有匹配路線","No matching routes","Keine passenden Linien","Подходящих линий нет","일치하는 노선 없음","一致する路線なし","Nenhuma linha encontrada"],
    alter: ["编辑站序","編輯站序","Edit stops","Haltefolge bearbeiten","Изменить порядок остановок","정류장 순서 편집","停車順を編集","Editar ordem das paradas"],
    skip: ["跳过","跳過","Skip","Halt überspringen","Скип.","건너뛰기","スキップ","Pular"],
    up: ["上移","上移","Up","Nach oben","Вверх","위로","上へ","Para cima"],
    down: ["下移","下移","Down","Nach unten","Вниз","아래로","下へ","Para baixo"],
    revert: ["撤销一步","撤銷一步","Undo","Letzten Schritt rückgängig machen","Отменить последний шаг","한 단계 실행 취소","1つ元に戻す","Desfazer última ação"],
    recompute: ["更新此线预览","更新此線預覽","Update route preview","Routenvorschau aktualisieren","Обновить предпросмотр линии","이 노선의 미리보기 갱신","ルートプレビューの更新","Atualizar prévia da linha"],
    original: ["恢复原站序","恢復原站序","Restore stops","Ursprüngliche Haltefolge wiederherstellen","Вернуть исходный порядок остановок","기존 정류장 순서 복원","元の停車順に戻す","Restaurar ordem das paradas"],
    pendingEdit: ["正在编辑候选 {id}。请先更新预览或取消本次改动。","正在編輯候選 {id}。請先更新預覽或取消本次改動。","Editing candidate {id}. Update the preview or cancel the edit.","Linienvorschlag {id} wird bearbeitet. Vorschau aktualisieren oder die Änderung verwerfen.","Редактируется вариант {id}. Обновите предпросмотр или отмените правку.","후보 {id}번 노선을 편집 중입니다. 미리보기를 갱신하거나 편집을 취소하세요.","候補 {id} を編集中です。プレビューを更新するか、編集を取り消してください。","Editando a linha candidata {id}. Atualize a prévia ou cancele a edição."],
    editingHint: ["普通线路至少保留 3 站。地图显示上次路径，更新后按新站序寻路。","普通路線至少保留 3 站。地圖顯示上次路徑，更新後按新站序尋路。","Keep at least three stops on regular lines. The map shows the previous path until you update the preview with the new stop order.","Bei regulären Linien mindestens drei verschiedene Haltestellen beibehalten. Die Karte zeigt bis zur Aktualisierung den bisherigen Fahrweg; danach wird er anhand der neuen Haltestellenfolge berechnet.","На обычной линии оставьте не менее трёх разных остановок. На карте пока показан прежний путь; обновите предпросмотр, чтобы пересчитать его по новому порядку остановок.","일반 노선은 서로 다른 정류장을 최소 세 곳 유지해야 합니다. 지도에는 직전 경로가 표시되며 갱신하면 새 정차 순서에 따라 경로를 다시 계산합니다.","一般路線では異なるバス停を3か所以上残してください。地図には前回の経路を表示しており、更新すると新しい停車順で経路を再計算します。","Nas linhas regulares, mantenha pelo menos três paradas. O mapa mostra o trajeto anterior; atualize a prévia para recalcular o trajeto conforme a nova ordem."],
    readOnlyStop: ["保留首站的固定枢纽，整条线至少保留两个不同站点。应用后重新计算路径。","保留首站的固定轉運站，整條路線至少保留兩個不同站點。套用後會重新計算路徑。","Keep the fixed hub first and at least two distinct stops. Apply changes to recalculate the path.","Der feste Verkehrsknoten muss der erste Halt bleiben. Mindestens zwei unterschiedliche Haltestellen müssen erhalten bleiben. Nach dem Anwenden wird der Fahrweg neu berechnet.","Первым оставьте заданный транспортный узел. Сохраните не менее двух разных остановок. Примените изменения для пересчёта пути.","첫 정류장은 교통 거점이어야 하며, 거점을 포함해 서로 다른 정류장을 두 곳 이상 남기세요. 적용하면 경로를 다시 계산합니다.","固定の交通拠点を先頭に置き、異なる停留所を合計 2 か所以上残してください。変更を適用すると経路を再計算します。","Mantenha o terminal fixo como primeira parada e pelo menos dois pontos distintos no total. Aplique as mudanças para recalcular o trajeto."],
    savedRoute: ["已修改","已修改","Edited","Bearbeitet","отредактированный","편집됨","編集済み","Editado"],
    maintenance: ["自动化与维护","自動化與維護","Automation & maintenance","Automatisierung und Wartung","Автоматизация и техническое обслуживание","자동화 및 유지 보수","オートメーションとメンテナンス","Automação e manutenção"],
    automate: ["自动化","自動化","Automation","Automatik","Автоматизация","자동 운영","自動化","Automação"],
    fleetHelp: ["手动由游戏和玩家管理。基准按昼夜计划调度，自适应还会应对持续排队。锁定和手改线路不自动调车。","手動模式由遊戲或玩家配車。日夜計畫依時段安排車輛。按客流增減還會處理持續排隊。已鎖定或經玩家修改的路線不會自動配車。","Manual leaves service to the game. Day/night follows planned service. Adaptive also responds to persistent queues. Locked and edited lines are exempt.","Bei manueller Steuerung disponieren Sie und das Spiel die Busse. Der Tag-Nacht-Modus folgt dem Fahrplan. Die bedarfsgerechte Zuteilung reagiert zusätzlich auf anhaltende Warteschlangen. Gesperrte oder manuell geänderte Linien werden nicht automatisch angepasst.","В ручном режиме автобусы назначают игрок и игра. Дневной и ночной режим следует плану. Режим по спросу дополнительно учитывает постоянные очереди. Заблокированные и изменённые вручную линии автоматически не корректируются.","수동 모드에서는 게임과 플레이어가 배차합니다. 주야간 모드는 시간대별 계획을 따르고, 수요 기반 모드는 대기열이 계속 길어질 때도 배차를 조정합니다. 잠겼거나 직접 수정한 노선은 자동 배차에서 제외됩니다.","手動ではゲームとプレイヤーが配車を管理します。昼夜別モードは計画に従い、需要連動モードは待ち客が多い状態が続く場合にも配車を調整します。保護中または手動で変更した路線は自動調整の対象外です。","No modo manual, o jogo e o jogador gerenciam os ônibus. O modo diurno e noturno segue o plano. O modo adaptativo também reage a filas persistentes. Linhas bloqueadas ou editadas manualmente ficam fora do ajuste automático."],
    managedHelp: ["全局操作仅影响本模组管理的线路。","全市自動營運設定僅適用於本模組管理的路線。","Global controls affect only routes managed by this mod.","Globale Aktionen betreffen nur Linien, die von diesem Mod verwaltet werden.","Глобальный контроль затрагивает только маршруты, управляемые этим модом.","공통 설정은 이 모드에서 관리하는 노선에만 영향을 줍니다.","グローバルコントロールは、このMODによって管理されたルートのみに影響します。","Controles globais afetam somente as rotas gerenciadas por este mod."],
    autoSuggestHelp: ["在「线路增减」里最多推荐 5 条能增加直达覆盖的线路。有新出行记录才会再次推荐，至少间隔 6 个游戏小时。面板打开或保留手动预览时暂停。自动增建需单独开启。","在「路線增減」最多推薦 5 條能增加直達涵蓋率的路線。有新出行紀錄才會再次推薦，至少間隔 6 個遊戲小時。開啟面板或保留手動預覽時暫停。自動增建須另行開啟。","Suggests up to 5 routes that improve direct coverage under “Add or remove lines”. Requires new trips and at least 6 game hours between suggestions. Pauses with the panel open or a manual preview saved. Automatic construction requires separate permission.","Unter „Linien hinzufügen oder entfernen“ erscheinen bis zu 5 Vorschläge für Linien, die die Direktabdeckung verbessern. Neue Vorschläge erfordern neue Fahrtdaten und mindestens 6 Spielstunden Abstand. Bei offenem Fenster oder gespeicherter manueller Vorschau pausiert die Suche. Das automatische Anlegen von Linien erfordert eine eigene Freigabe.","В разделе «Добавление и снятие линий» предлагается до 5 линий, повышающих охват поездок без пересадок. Подбор запускается при новых записях о поездках с интервалом не менее 6 игровых часов. При открытом окне или сохранённом ручном предпросмотре подбор приостановлен. Для автоматического создания линий нужно отдельное разрешение.","‘노선 증감’에서 직통 수요 충족률을 높이는 노선을 최대 5개 추천합니다. 새 통행 기록이 있어야 다시 추천하며 간격은 게임 내 최소 6시간입니다. 창이 열려 있거나 수동 미리보기가 남아 있으면 일시 중지됩니다. 노선 자동 추가는 별도로 허용해야 합니다.","「路線の増減」で直通移動を増やせる路線を最大5本提案します。新しい移動記録がある場合のみ、ゲーム内で6時間以上空けて提案します。パネルを開いている間や手動プレビューが残っている間は停止します。自動追加には別途許可が必要です。","Em “Adicionar e remover linhas”, sugere até 5 linhas para viagens sem ligação direta. Requer novos registros de viagens e um intervalo mínimo de 6 horas de jogo. Pausa com o painel aberto ou uma prévia manual ativa. A criação automática exige autorização à parte."],
    manualDraft: ["预览草稿 · 暂停自动扩网","預覽草稿 · 暫停自動擴網","Draft open · Auto expansion paused","Vorschau offen · Automatischer Netzausbau pausiert","Предпросмотр открыт · Авторасширение сети приостановлено","미리보기 유지 중 · 노선 자동 추가 일시 중지","プレビュー保持中・路線の自動追加を一時停止","Prévia aberta · Expansão automática pausada"],
    discardPreview: ["放弃预览","捨棄預覽","Discard preview","Vorschau verwerfen","Отбросить предпросмотр","미리보기 취소","プレビューを破棄","Descartar a prévia"],
    discardHint: ["放弃本次预览及选线草稿。现有线路和设置会保留。窗口关闭后，已授权的自动规划可以继续。","捨棄這次預覽及路線選取草稿。現有路線和設定會保留。關閉視窗後，已授權的自動規劃可以繼續。","Discard this preview and its route selection. Existing lines and settings stay. Authorized automatic planning can resume after you close this window.","Verwirft diese Vorschau und die aktuelle Linienauswahl. Bestehende Linien und Einstellungen bleiben erhalten. Nach dem Schließen des Fensters kann die erlaubte automatische Planung fortgesetzt werden.","Текущий предпросмотр и выбор линий будут отменены. Существующие линии и настройки сохранятся. После закрытия окна разрешённое автоматическое планирование сможет продолжиться.","현재 미리보기와 노선 선택을 취소합니다. 기존 노선과 설정은 유지됩니다. 창을 닫으면 허용한 자동 계획이 다시 진행될 수 있습니다.","今回のプレビューと路線の選択を破棄します。既存路線と設定は維持されます。ウィンドウを閉じると、許可した自動計画を再開できます。","Descarta a prévia e a seleção de linhas. As linhas existentes e as configurações serão mantidas. O planejamento automático autorizado pode continuar após fechar a janela."],
    keepPreview: ["保留预览","保留預覽","Keep preview","Vorschau behalten","Сохранить предпросмотр","유지","保持する","Manter a prévia"],
    confirmDiscard: ["确认放弃预览","確認捨棄預覽","Confirm discarding preview","Verwerfen der Vorschau bestätigen","Подтвердить отмену предпросмотра","미리보기 취소 확인","プレビューの破棄を確定","Confirmar descarte da prévia"],
    autoRepairHelp: ["线路持续中断时，请游戏重新计算行车和步行路线。站点位置和顺序保持不变。","路線持續中斷時，請遊戲重新計算行車和步行路線。站點位置和順序保持不變。","Asks the game to recalculate driving and walking paths after persistent disruptions. Stop locations and order stay the same.","Bei anhaltenden Unterbrechungen berechnet das Spiel Fahr- und Fußwege neu. Lage und Reihenfolge der Haltestellen bleiben erhalten.","Если разрыв пути сохраняется, игра пересчитает пути автобусов и пешеходов. Расположение и порядок остановок сохранятся.","연결 문제가 지속되면 게임에 버스 및 보행 경로 재계산을 요청합니다. 정류장 위치와 순서는 유지합니다.","経路の途切れが続くと、ゲームに走行経路と徒歩経路の再計算を依頼します。バス停の位置と順序は変わりません。","Se a interrupção persistir, solicita ao jogo que recalcule os trajetos de ônibus e a pé. A posição e a ordem dos pontos de ônibus são mantidas."],
    autoExpandHelp: ["连续两次发现同一方向有出行缺口后，每轮最多增建 1 条能补足覆盖且不重复的公交线。保留现有线路和手绘线路。","連續兩次發現同一方向有出行缺口後，每輪最多新增 1 條能補足涵蓋且不重複的公車路線。現有路線與手動建立的路線會保留。","After two consecutive findings of the same service gap, add at most one line per round that improves coverage and does not duplicate an existing route. Existing and player-built lines stay.","Wird dieselbe Versorgungslücke zweimal in Folge erkannt, wird pro Runde höchstens eine zusätzliche Buslinie gebaut. Sie muss die Abdeckung verbessern und darf keine bestehende Linie duplizieren. Bestehende und selbst erstellte Linien bleiben erhalten.","Если один и тот же пробел в охвате поездок в заданном направлении обнаружен дважды подряд, за один цикл добавляется не более одной автобусной линии, расширяющей охват и не дублирующей существующую линию. Существующие линии, включая созданные игроком, сохраняются.","같은 방향의 수요 미충족 구간이 두 번 연속 확인되면, 한 번에 최대 1개 노선을 추가합니다. 새 노선은 수요 충족률을 높이고 기존 노선과 중복되지 않아야 합니다. 기존 노선과 플레이어가 직접 만든 노선은 유지됩니다.","同じ方向の未対応需要が2回続けて見つかった場合、1回につき最大1本の路線を追加します。新路線はカバー範囲を広げ、既存路線と重複しない場合に限ります。既存路線と手動で作成した路線は残ります。","Se a mesma lacuna for detectada duas vezes seguidas, cada rodada pode criar no máximo 1 linha. Ela precisa ampliar a cobertura sem duplicar outra linha. As linhas existentes e as criadas pelo jogador ficam."],
    autoSuggest: ["自动建议","自動建議","Automatic suggestions","Automatische Vorschläge","Автоподбор линий","자동 추천","自動提案","Sugestões automáticas"],
    autoRepair: ["自动修复","自動修復","Auto repair","Automatische Linienreparatur","Автовосстановление линий","노선 자동 복구","路線の自動修復","Correção automática de linhas"],
    autoExpand: ["自动扩网","自動擴網","Auto expansion","Automatischer Netzausbau","Авторасширение сети","노선망 자동 확장","路線網の自動拡張","Expansão automática da rede"],
    deepDiagnostics: ["深度诊断","深度診斷","Deep diagnostics","Tiefdiagnostik","Глубокая диагностика","상세 진단","深い診断","Diagnósticos profundos"],
    deepDiagnosticsHelp: ["本次读档期间记录乘客寻路，可能影响性能。","本次讀檔期間記錄乘客尋路，可能影響效能。","Logs passenger pathfinding for this session. May affect performance.","Protokolliert die Wegsuche der Fahrgäste für diese Sitzung. Kann die Leistung beeinträchtigen.","До конца сеанса в журнал записывается поиск путей пассажиров. Это может снизить производительность.","이번 세션 동안 승객의 경로 탐색을 기록합니다. 성능에 영향을 줄 수 있습니다.","今回のプレイ中、乗客の経路探索をログに記録します。動作が重くなる場合があります。","Registra o cálculo dos trajetos dos passageiros durante esta sessão. Pode afetar o desempenho."],
    confirmEnable: ["确认启用","確認啟用","Confirm enable","Aktivierung bestätigen","Подтвердить включение","활성화 확정","有効にする","Confirmar ativação"],
    acceptEdits: ["接受当前名称和站序","接受當前名稱和站序","Accept edits","Aktuellen Namen und Haltestellenfolge übernehmen","Принять правки","현재 이름과 정차 순서 승인","編集を受け入れる","Aceitar edições."],
    confirmAction: ["确认执行","確認執行","Confirm","Bestätigen","Подтвердить","확인","実行する","Confirmar"],
    issuesOnly: ["只看异常","只看異常","Issues only","Nur Linien mit Störungen","Только проблемные линии","문제 만","課題のみ","Apenas linhas com problemas"],
    noIssues: ["目前没有异常线路","目前沒有異常路線","No issues detected","Keine erkannten Probleme","Не выявлено никаких проблем","발견 된 문제 없음","問題は見つかりませんでした。","Nenhum problema detectado."],
    wait: ["平均候车 {minutes} 分钟","平均候車 {minutes} 分鐘","Average wait {minutes} min","Durchschnittliche Wartezeit {minutes} min","Среднее ожидание {minutes} мин.","평균 대기 시간 {minutes}분","平均待機時間 {minutes} 分","Espera média de {minutes} min"],
    targetNow: ["动态目标 {count} 辆","動態目標 {count} 輛","Adaptive target {count} buses","Bedarfsgerechtes Ziel: {count} Busse","Цель по спросу: {count} автобусов","수요 기반 배차 목표 {count}대","需要に応じた目標 {count} 台","Meta adaptativa de {count} ônibus"],
    control: ["管理此线","管理此線","Manage","Verwalten","Управлять","관리","この路線を管理","Gerenciar"],
    hideControl: ["收起管理","收起管理","Hide controls","Steuerung ausblenden","Свернуть управление","제어 숨기기","コントロールを隠す","Esconda os controles."],
    waitingTrend: ["候车趋势","候車趨勢","Queue trend","Entwicklung der Warteschlangen","Динамика очередей","대기 인원 추이","待ち客数の推移","Evolução da fila"],
    fault: ["异常路段 {leg}","異常路段 {leg}","Affected segment {leg}","Betroffener Streckenabschnitt {leg}","Проблемный участок {leg}","문제가 있는 구간 {leg}","問題のある区間 {leg}","Trecho com problema {leg}"],
    protectedCount: ["保留 {count} 条受保护线路","保留 {count} 條受保護路線","Keep {count} protected lines","{count} geschützte Linien bleiben erhalten","Защищённые линии, которые сохранятся: {count}","보호된 노선 {count}개 유지","保護中の {count} 路線を維持","Manter {count} linhas protegidas"],
    clearCounts: ["本次将移除 {count} 条。","本次將移除 {count} 條。","{count} lines will be removed.","{count} Linien werden entfernt.","Будет удалено линий: {count}.","노선 {count}개를 삭제합니다.","{count} 路線を削除します。","Serão removidas {count} linhas."],
    stopsCount: ["本次将删除 {count} 个路边公交站。","這次將刪除 {count} 個路邊公車站。","{count} roadside bus stops will be deleted.","{count} Bushaltestellen am Straßenrand werden gelöscht.","Будут удалены уличные автобусные остановки: {count}.","도로변 버스 정류장 {count}곳을 삭제합니다.","路上のバス停 {count} か所を削除します。","Serão excluídos {count} pontos de ônibus nas vias."],
    fullConfirm: ["我了解全市影响","我了解這項操作對全市的影響","I understand the citywide impact","Ich verstehe die Folgen für die gesamte Stadt","Я понимаю последствия для всего города","시 전체에 미치는 영향을 확인했습니다","市全体に及ぶ影響を理解しました","Entendo o impacto em toda a cidade"],
    swapTitle: ["确认线网替换","確認路網替換","Review replacement","Netzersatz prüfen","Проверка замены сети","노선망 교체 검토","路線網の入れ替えを確認","Revisar a substituição da rede"],
    swapDetail: ["已暂时停运旧线 {swapOld} 条，新线 {swapNew} 条。新线中断 {swapBroken} 条，寻路中 {swapPending} 条。","已暫時停運舊線 {swapOld} 條，新線 {swapNew} 條。新線中斷 {swapBroken} 條，尋路中 {swapPending} 條。","{swapOld} previous lines paused. {swapNew} new lines, {swapBroken} interrupted and {swapPending} routing.","Der Betrieb von {swapOld} bisherigen Linien ist vorübergehend ausgesetzt. Von {swapNew} neuen Linien sind {swapBroken} unterbrochen und für {swapPending} wird der Fahrweg noch berechnet.","Прежних линий на паузе: {swapOld}. Новых линий: {swapNew}. Из них прервано: {swapBroken}, рассчитывают путь: {swapPending}.","기존 노선 {swapOld}개가 일시 정지되었습니다. 새 노선 {swapNew}개 중 {swapBroken}개는 운행이 끊겼고 {swapPending}개는 경로를 계산 중입니다.","元の {swapOld} 路線を休止しました。新しい {swapNew} 路線のうち、{swapBroken} 路線は運行が途切れ、{swapPending} 路線は経路を計算中です。","Foram suspensas {swapOld} linhas antigas. Das {swapNew} novas linhas, {swapBroken} estão interrompidas e {swapPending} ainda calculam o trajeto."],
    finishSwap: ["保留新网，移除旧线","保留新網，移除舊線","Keep new, delete previous","Neue Linien behalten, alte löschen","Оставить новые линии, удалить прежние","새 노선 유지 및 기존 노선 삭제","新しい路線を採用し、元の路線を削除","Manter as novas linhas e excluir as anteriores"],
    undoSwap: ["恢复旧网，移除新线","恢復舊網，移除新線","Restore previous, delete new","Alte Linien wiederherstellen, neue löschen","Восстановить прежние линии, удалить новые","기존 노선 복원 및 새 노선 삭제","元の路線を復元し、新しい路線を削除","Restaurar as linhas anteriores e excluir as novas"],
    swapHint: ["确认后会永久删除另一批中可移除的线路。受保护的线路会保留。","確認後會永久刪除另一批中可移除的路線。受保護的路線會保留。","Confirming permanently removes eligible lines from the other set. Protected lines are kept.","Die Bestätigung löscht die entfernbaren Linien der anderen Gruppe endgültig. Geschützte Linien bleiben bestehen.","После подтверждения линии из другого набора, которые допускается удалить, будут удалены навсегда. Защищённые линии сохранятся.","확정하면 선택하지 않은 쪽에서 삭제 대상인 노선을 영구 삭제합니다. 보호 중인 노선은 유지됩니다.","確定すると、採用しなかった側のうち削除対象の路線を完全に削除します。保護中の路線は残ります。","Ao confirmar, as linhas que podem ser removidas do outro conjunto serão excluídas permanentemente. As linhas protegidas serão mantidas."],
    unavailable: ["暂时无法读取，稍后再试。","暫時無法讀取，稍後再試。","Unavailable. Try again shortly.","Nicht verfügbar. Versuchen Sie es bald wieder.","Временно недоступно. Повторите попытку позже.","사용할 수 없습니다. 다시 한번 시도해 보세요.","利用できません。もう一度お試しください。","Indisponível, tente novamente em breve."],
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
    Backbone: ["正在规划干线","正在規劃幹線","Planning trunk routes","Hauptlinien werden geplant","Планирование магистральных линий","간선 노선 계획 중","幹線路線を計画中","Planejando rotas troncais"],
    Feeders: ["正在规划支线","正在規劃支線","Planning feeder routes","Zubringer werden geplant","Планирование подвозящих линий","지선 노선 계획 중","フィーダー路線を計画中","Planejando rotas alimentadoras"],
    PreparingPreview: ["正在计算线路预览和覆盖缺口","正在計算路線預覽與涵蓋缺口","Calculating route previews and coverage gaps","Routenvorschauen und Lücken werden berechnet","Расчёт предпросмотра и пробелов охвата","노선 미리보기와 수요 미충족 구간 계산 중","路線プレビューとカバレッジ不足を計算中","Calculando prévias de rotas e lacunas de cobertura"],
    PreviewReady: ["预览已完成，勾选要生成的线路","預覽已完成，勾選要產生的路線","Preview ready. Select the routes to generate.","Vorschau fertig. Routen zum Erstellen wählen.","Предпросмотр готов. Выберите маршруты для создания.","미리보기 준비 완료. 생성할 노선을 선택하세요.","プレビュー完了。生成する路線を選択してください。","Prévia pronta. Selecione as rotas a gerar."],
    PreviewStale: ["道路或设置已变化，请重新计算预览","道路或設定已變更，請重新計算預覽","Roads or settings changed. Recalculate the preview.","Straßen oder Einstellungen geändert. Vorschau neu berechnen.","Дороги или настройки изменились. Пересчитайте предпросмотр.","도로 또는 설정이 변경되었습니다. 미리보기를 다시 계산하세요.","道路または設定が変更されました。プレビューを再計算してください。","Vias ou configurações mudaram. Recalcule a prévia."],
    Selecting: ["正在按出行覆盖选线","正在按出行涵蓋選線","Selecting routes by journey coverage","Routen nach Fahrtabdeckung werden gewählt","Отбор маршрутов по охвату поездок","통행 수요 충족률에 따라 노선 선택 중","対応できる移動の多さをもとに路線を選択中","Selecionando rotas pela cobertura de viagens"],
    Placing: ["正在放置公交站","正在放置公車站","Placing bus stops","Bushaltestellen werden platziert","Размещение автобусных остановок","버스 정류장 배치 중","バス停を配置中","Instalando pontos de ônibus"],
    Removing: ["正在移除生成线路","正在移除已產生路線","Removing generated routes","Generierte Routen werden entfernt","Удаление сгенерированных маршрутов","생성된 노선 제거 중","生成路線を削除中","Removendo rotas geradas"],
    RemovingStops: ["正在删除路边公交站","正在刪除路邊公車站","Removing roadside bus stops","Straßenrand-Bushaltestellen werden entfernt","Удаление придорожных остановок","노변 버스 정류장 삭제 중","路肩のバス停を削除中","Removendo pontos de ônibus à beira das vias"],
    StopsRemoved: ["路边公交站清理完成","路邊公車站清理完成","Roadside stop cleanup complete","Straßenrand-Haltestellen bereinigt","Придорожные остановки убраны","노변 정류장 정리 완료","路上のバス停の削除が完了しました。","Limpeza dos pontos de ônibus à beira das vias concluída"],
    Emitting: ["正在接通公交线路","正在接通公車路線","Connecting bus routes","Buslinien werden verbunden","Подключение автобусных маршрутов","버스 노선 연결 중","バス路線を接続中","Conectando rotas de ônibus"],
    Auditing: ["正在检查游戏实际行车路径","正在檢查遊戲實際行車路徑","Checking the in-game driving paths","Spiel-Fahrwege werden geprüft","Проверка игровых путей движения","게임 주행 경로 확인 중","ゲーム内の走行経路を確認中","Verificando os caminhos de condução do jogo"],
    CheckingPassengers: ["正在检查市民能否步行到站并乘车。暂停时请恢复模拟。","正在檢查市民能否步行到站並乘車。暫停時請恢復模擬。","Checking passenger access and riding paths. Resume the simulation if paused.","Fußwege zu Haltestellen und Fahrgastwege werden geprüft. Setzen Sie die Simulation fort, falls sie pausiert ist.","Проверяется, могут ли пассажиры пройти пешком к остановкам и проехать на автобусе. Если симуляция приостановлена, возобновите её.","승객 접근 및 탑승 경로 확인 중. 일시정지 상태면 시뮬레이션을 재개하세요.","乗客のアクセスと乗車経路を確認中。一時停止中はシミュレーションを再開してください。","Verificando acesso e trajetos dos passageiros. Retome a simulação se estiver pausada."],
    PassengerCheckFailed: ["新方案未通过乘客寻路检查，保留原有线路","新方案未通過乘客尋路檢查，保留原有路線","Passenger path checks failed. Existing lines were kept.","Passagierpfadprüfungen fehlgeschlagen. Bestehende Linien bleiben.","Проверка пассажирских путей не пройдена. Маршруты сохранены.","승객 경로 확인 실패. 기존 노선이 유지되었습니다.","乗客経路の確認に失敗しました。既存の路線は維持されます。","A verificação de trajetos dos passageiros falhou. As linhas existentes foram mantidas."],
    DirectPartiallyApplied: ["部分线路已生成", "部分路線已建立", "Some selected lines were built.", "Einige ausgewählte Linien wurden erstellt.", "Часть выбранных маршрутов создана.", "선택한 노선 일부를 생성했습니다.", "選択した路線の一部を作成しました。", "Parte das linhas selecionadas foi criada."],
    DirectApplied: ["所选线路已按原站序生成","所選路線已按原站序產生","Selected routes generated with their original stop order.","Gewählte Routen mit ursprünglicher Haltestellenfolge erstellt.","Выбранные маршруты созданы с исходным порядком остановок.","선택한 노선이 원래 정류장 순서대로 생성되었습니다.","選択した路線を元の停車順で生成しました。","Rotas selecionadas geradas com sua ordem original de paradas."],
    VehicleSelectionIncompatible: ["部分公交车场无法派出所选车型。请补选这些车场支持的车型。","部分公車車庫無法派出所選車型。請加選這些車庫支援的車型。","Some bus depots cannot dispatch the selected models. Add a model supported by each depot.","Einige Busdepots können die gewählten Modelle nicht einsetzen. Wählen Sie zusätzlich passende Modelle für diese Depots.","Некоторые автобусные парки не могут выпускать выбранные модели. Добавьте модель, совместимую с каждым из этих парков.","일부 버스 차고지는 선택한 모델을 출고할 수 없습니다. 해당 차고지에서 지원하는 모델을 추가로 선택하세요.","選択した車種を配車できないバス車庫があります。これらの車庫に対応する車種を追加してください。","Algumas garagens não podem enviar os modelos escolhidos. Selecione também modelos compatíveis com essas garagens."],
    DirectCreationFailed: ["有线路或站点无法创建，本次未替换原线网","有路線或站點無法建立，本次未替換原路網","Some lines or stops could not be created. The existing network was kept.","Einige Linien oder Haltestellen konnten nicht erstellt werden. Bestehendes Netz bleibt.","Некоторые линии или остановки не созданы. Существующая сеть сохранена.","일부 노선 또는 정류장을 생성하지 못했습니다. 기존 노선망은 유지되었습니다.","一部の路線または停留所を作成できませんでした。既存のネットワークは維持されます。","Algumas linhas ou paradas não puderam ser criadas. A rede existente foi mantida."],
    AuditFailed: ["新方案未通过行车路径检查","新方案未通過行車路徑檢查","The proposed routes did not pass path checks.","Die vorgeschlagenen Routen bestanden die Wegprüfung nicht.","Предложенные маршруты не прошли проверку путей.","제안된 노선이 경로 확인을 통과하지 못했습니다.","提案された路線が経路確認を通過しませんでした。","As rotas propostas não passaram na verificação de caminhos."],
    CoverageFailed: ["线网覆盖不足，生成未完成","路網涵蓋不足，產生未完成","Network incomplete: insufficient coverage","Netz unvollständig: Abdeckung zu gering","Сеть неполная: недостаточный охват","노선망 생성 미완료: 수요 충족률 부족","ネットワーク未完了: カバレッジ不足","Rede incompleta: cobertura insuficiente"],
    Complete: ["已启用通过审核的线网","已啟用通過審核的路網","Verified network activated","Geprüftes Netz aktiviert","Проверенная сеть активирована","검증을 통과한 노선망 활성화 완료","検証済みネットワークを有効化しました","Rede verificada ativada"],
    LimitedNetwork: ["已启用通过审核的线路，仍有覆盖缺口或数量不足","已啟用通過審核的路線，仍有涵蓋缺口或數量不足","Verified routes activated with coverage or route-count gaps","Geprüfte Routen aktiviert, mit Lücken in Abdeckung oder Anzahl","Проверенные маршруты активированы, но охват или число маршрутов остаются недостаточными.","검증된 노선 활성화 완료 · 수요 충족률 또는 노선 수 부족","検証済み路線を有効化しました（カバレッジまたは件数の不足あり）","Rotas verificadas ativadas com lacunas de cobertura ou quantidade"],
    ExistingNetwork: ["已载入存档中的线网","已載入存檔中的路網","Existing network loaded","Bestehendes Netz geladen","Существующая сеть загружена","저장 파일에서 기존 노선망을 불러왔습니다.","既存のネットワークを読み込みました","Rede existente carregada"],
    TooFewSites: ["可用站位不足，保留现有线网","可用站位不足，保留現有路網","Too few suitable sites. Existing network kept.","Zu wenige geeignete Standorte. Bestehendes Netz bleibt.","Слишком мало подходящих мест. Существующая сеть сохранена.","설치 가능한 정류장 위치가 부족합니다. 기존 노선망을 유지했습니다.","適切な設置場所が不足しています。既存のネットワークは維持されます。","Poucos locais adequados. A rede existente foi mantida."],
    MissingStopPrefab: ["找不到可用的公交站样式，保留现有线网","找不到可用的公車站樣式，保留現有路網","Bus stop asset unavailable. Existing network kept.","Bushaltestellen-Asset nicht verfügbar. Bestehendes Netz bleibt.","Нет доступного объекта автобусной остановки. Существующая сеть сохранена.","사용 가능한 버스 정류장 에셋을 찾지 못했습니다. 기존 노선망을 유지했습니다.","バス停アセットを利用できません。既存のネットワークは維持されます。","Nenhum modelo de ponto de ônibus disponível. A rede existente foi mantida."],
    TooFewConfirmedStops: ["成功放置的公交站不足，保留现有线网","成功放置的公車站不足，保留現有路網","Too few confirmed stops. Existing network kept.","Zu wenige bestätigte Haltestellen. Bestehendes Netz bleibt.","Слишком мало подтверждённых остановок. Сеть сохранена.","설치가 확인된 정류장이 부족합니다. 기존 노선망을 유지했습니다.","確認済みの停留所が不足しています。既存のネットワークは維持されます。","Poucas paradas confirmadas. A rede existente foi mantida."]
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

// Gameface can ignore locale options. Round first, then apply the separators
// for the eight supported display languages without relying on Intl.
function displayNumber(value,lang,digits){
    if(!Number.isFinite(value))return "—";
    const fixed=Math.abs(value).toFixed(digits??2);
    const [integer,decimal]=fixed.split(".");
    const fraction=digits==null?(decimal||"").replace(/0+$/,""):decimal;
    const comma=lang===3||lang===4||lang===7;
    const group=lang===4?"\u00a0":comma?".":",";
    const sign=value<0&&Number(fixed)!==0?"-":"";
    return sign+integer.replace(/\B(?=(\d{3})+(?!\d))/g,group)+(fraction?(comma?",":".")+fraction:"");
}

function formatNumber(value) {
    return String(Number(value.toFixed(2)));
}

const presets = {
    StopReachMeters: [[250, "shortWalk"], [400, "normalWalk"], [600, "longWalk"]],
    TransferWalkMeters: [[60, "shortWalk"], [120, "normalWalk"], [240, "longWalk"]],
    SpacingSpread: [[0,"uniformStops"],[1.5,"variableStops"],[3,"widerStops"]],
    TransferSnapMeters: [[0,"disabled"],[20,"shortWalk"],[50,"longWalk"]],
    ObservedShare: [[25, "estimatesFirst"], [50, "mixedDemand"], [80, "observationsFirst"]],
    StopSpacingMeters: [[200,"closerStops"],[300,"balancedStops"],[600,"fartherStops"]]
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

function Fold({ label, children, memory, field, defaultOpen=false }) {
    const [expanded, setExpanded] = useState(memory?.[field] ?? defaultOpen);
    useEffect(()=>{if(memory)memory[field]=expanded;},[memory,field,expanded]);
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
                ? text(name) + " · " + fill(text("metersUnit"), { v: formatNumber(value) }) : text(name)+(option.key==="ObservedShare"?" · "+value+"%":"");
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
        return copy;
    });
    const pending=Object.keys(edits);
    const actions=pending.length>0 && h("div",{className:"dbl-draft-card"},
        h("p",{className:"dbl-note"},fill(text("unsaved"),{count:pending.length})),
        h("div",{className:"dbl-inline"},
            h(Action,{tone:"primary",disabled:busy,onClick:()=>trigger(group,"setOptions",JSON.stringify(
                pending.map(key=>({key,value:edits[key]}))))},text("saveDraft")),
            h(Action,{onClick:()=>setEdits({})},text("discardDraft"))));
    const basic = ["StopSpacingMeters", "SpacingSpread", "StopReachMeters", "TransferSnapMeters", "ShowTransferForecast"];
    if (byKey.get("ShowTransferForecast")?.value === true) basic.push("TransferWalkMeters");
    function renderOption(option) {
        const key = option.key;
        const label = localization.translate(option.label, text(key));
        const helpKey="setting"+key;
        const automatic = automaticDistances[key];
        const inMeters = automatic !== undefined;
        let description = localization.translate(option.description, "");
        if (copy[helpKey] || copyFallback[helpKey]) {
            description = text(helpKey);
            if (typeof option.value === "number")
                description = fill(description,{v:inMeters ? distanceLabel(option, text) : formatNumber(option.value),
                    pct:text.number(option.value*100),distance:text.number(option.value,1)});
        }
        const choices = presets[key];
        const checked = option.value;
        let control;
        if (key === "UseRoadNames") {
            control = h(Pick,{text,labels:["nameByRoad","nameByNumber"],value:checked?0:1,
                onPick:index=>send(key,index===0?1:0)});
        } else if (typeof option.value === "boolean") {
            control = h("button", {
                type: "button", className: "dbl-switch", role: "switch",
                "aria-label": label, "aria-checked": checked,
                onClick: () => send(key, option.value ? 0 : 1)
            }, buttonLabel(checked ? text("enabled") : text("disabled")));
        } else {
            control = h(PresetSetting, { option, choices, label, text, send, showDistance: inMeters });
        }
        return h("div", { key, className: "dbl-setting-card" },
            h("div", { className: "dbl-setting-editor" }, h("h3", null, label), control),
            description &&
                h("p", { className: "dbl-setting-description" }, description));
    }

    return h("div",{className:"dbl-settings-shell"},
        h(PlannerSidebar,{text,drawer:true},
            h("section",{className:"dbl-planning-settings dbl-studio","aria-label":text("settings")},
                h("div",{className:"dbl-duo"},
                    h("section",{className:"dbl-sheet"},
                        h("h3",null,text("sStops")),
                        h("p",{className:"dbl-note"},text("walkingPlanOnly")),
                        basic.map(key=>byKey.get(key)).filter(Boolean).map(renderOption)),
                    h("section",{className:"dbl-sheet"},
                        h("h3",null,text("sDemand")),
                        byKey.has("UseRoadNames")&&renderOption(byKey.get("UseRoadNames")),
                        byKey.has("ObservedShare")&&renderOption(byKey.get("ObservedShare")),
                        h("p",{className:"dbl-note"},fill(text("basedOn"),{n:text.number(metrics.recorded||state.collectedTrips||0)})),
                        h("div",{className:"dbl-settings-footer"},
                            reset?h("div",{className:"dbl-inline"},
                                h(Action,{onClick:()=>setReset(false)},text("cancel")),
                                h(Action,{tone:"danger",disabled:busy,onClick:()=>{setReset(false);setEdits({});trigger(group,"resetPlanningOptions");}},text("resetPlanningOptions"))) :
                            h(Action,{disabled:busy,onClick:()=>setReset(true)},text("resetPlanningOptions"))))))),
        h("div",{className:"dbl-apply-bar"},actions,
            (!pending.length||feedback.applied===false)&&h("p",{className:"dbl-note",role:"status"},
                text(typeof feedback.applied!=="boolean"?"planScope":feedback.applied?"preferenceApplied":"preferenceFailed"))));
}

function fill(template, values) {
    return template.replace(/\{(\w+)\}/g,(match,key)=>{
        const value=values[key];
        return typeof value==="number"&&!Number.isInteger(value)?(Number.isFinite(value)?formatNumber(value):"—"):value??match;
    });
}

function Operations({ state, text, lang }) {
    const statusKey=state.backgroundRecommendation&&!state.busy&&state.status==="PreviewReady"
        ?state.lines>0?"ExistingNetwork":"Idle":state.status;
    const status = statusCopy[statusKey]?.[lang] ?? text("loading");
    return h("div", { className: "dbl-status", "aria-live": "polite" },
        h("span", { className: state.busy ? "dbl-status-dot dbl-status-dot--busy" : "dbl-status-dot" }),
        h("span", null, status),
        state.busy && h("strong", { className: "dbl-progress-value" }, Math.round((state.progress ?? 0) * 100) + "%"));
}

function TransitMark({ large = false }) {
    return h("div", { className: large ? "dbl-emblem dbl-emblem--large" : "dbl-emblem", "aria-hidden":true },
        ["coach","windshield","line","light-l","light-r","wheel-l","wheel-r"].map(part =>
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
    const count=confirming==="cityBus" ? state.cityBusLines : state.removableLines ?? state.lines;
    const citywide=confirming==="cityBus";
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
        confirming && Number.isFinite(count) && h("strong",null,fill(text("clearCounts"),{count})),
        confirming==="lines" && state.protectedLines>0 && h("p",{className:"dbl-note"},fill(text("protectedCount"),{count:state.protectedLines})),
        citywide && h("button",{type:"button",className:"dbl-preset","aria-pressed":acknowledged,onClick:()=>setAck(acknowledged?null:confirmationKey)},
            buttonLabel((acknowledged?"✓  ":"")+text("fullConfirm"))),
        confirming === "lines" || confirming === "cityBus"
            ? h("div", null,
                h("p", { className: "dbl-note" }, text(confirming === "cityBus" ? "clearCityBusLinesDescription" : "removeDescription")),
                h("div", { className: "dbl-actions" },
                    h(Action, { tone: "danger", disabled: locked || !matched || count===0 || (citywide&&!acknowledged), onClick: () => run(confirming === "cityBus" ? "clearCityBusLines" : "clearLines") },
                        text(confirming === "cityBus" ? "confirmCityBusLines" : "confirmRemove")),
                    h(Action, { onClick: () => setConfirming(null) }, text("keepRoutes"))))
                : h("div",{className:"dbl-studio dbl-danger-list"},
                    h("h3",null,text("dangerHead")),h("p",{className:"dbl-note"},text("dangerNote")),
                    [["lines","remove","dangerLines",state.removableLines??state.lines],["cityBus","clearCityBusLines","dangerCityBusLines",state.cityBusLines]].map(([key,label,hint,n])=>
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

function MapView({ draft, map, scenario, routeById, focus, stopFocus, text, busy, cameraX = 1, cameraZ = 0, plannerX = 1, plannerZ = 0, onPick, editing, drawer, noTrips }) {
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
    const savedView=draft.current.projection;
    const [follow, setFollow] = useState(savedView?.follow ?? false);
    const [whole, setWhole] = useState(savedView?.whole ?? false);
    const headingX = follow ? cameraX : plannerX;
    const headingZ = follow ? cameraZ : plannerZ;
    const length = Math.hypot(headingX, headingZ);
    const rx = length > 0 ? headingX / length : 1;
    const rz = length > 0 ? headingZ / length : 0;
    // Camera right in the ground plane. Canvas Y points down, opposite to the camera's projected up.
    const horizontal = (x, z) => x * rx + z * rz;
    const vertical = (x, z) => x * rz - z * rx;
    const root = useRef(null);
    const canvas = useRef(null);
    const drag = useRef(null);
    const [layers, setLayers] = useState(savedView?.layers ?? { numbers:true, stops:true, served:true, gaps:true, destinations:false, estimated:false, existingRoutes:false });
    const [inspected,setInspected]=useState(null);
    const projection=useRef(null);
    // Older map exports may supply pairs. Use the same flat world coordinates as the street layer.
    const existing=useMemo(()=>(map.existingRoutes??[]).map(line=>{
        const points=line?.points??[];
        return Array.isArray(points[0]) ? points.flat() : points;
    }).filter(path=>path.length>=4),[map]);
    const singleLine=focus!=null;
    const showExisting=existing.length>0 && layers.existingRoutes && !singleLine;
    const [view, setView] = useState(savedView?.view ?? INITIAL_VIEW);
    useEffect(()=>{draft.current.projection={view,layers,whole,follow};},[draft,view,layers,whole,follow]);
    const [unsupported, setUnsupported] = useState(false);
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
            const cx = (minX + maxX) / 2;
            const cy = (minZ + maxZ) / 2;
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
            // Project actual origins, never a centroid recomputed in screen space.
            // Overlapping translucent halos show concentrations without moving individual points.
            const demand=!singleLine&&(layers.served||layers.gaps)?scenario.demand??[]:[];
            projection.current.demand=demand;
            const markerScale=Math.max(.3,Math.min(1,Math.sqrt(scale*3)));
            const detail=Math.min(1,Math.max(0,(view.zoom-1)/2));
            function disk(px,py,radius,color,alpha){
                ctx.globalAlpha=alpha;
                ctx.fillStyle=color;
                ctx.beginPath();
                ctx.arc(px,py,radius,0,2*Math.PI);
                ctx.fill();
            }
            for(const [u,v,covered,uncovered] of demand){
                const served=layers.served?covered:0, missed=layers.gaps?uncovered:0;
                const total=served+missed;
                if(!(total>0))continue;
                const px=x(u,v),py=y(u,v);
                if(px< -18||py< -18||px>width+18||py>height+18)continue;
                const weight=Math.min(1,Math.log1p(total)/Math.log(101));
                const radius=1.15+2.1*weight+detail*1.2;
                const tone=served?"#70dda2":"#ffa459";
                disk(px,py,radius*1.85,tone,.10);
                disk(px,py,radius,tone,.54+.17*weight);
                if(served&&missed)disk(px,py,radius*Math.min(.88,Math.max(.36,Math.sqrt(missed/total))),"#ffa459",.9);
            }
            ctx.globalAlpha=.78;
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
            const detailStops=focus!=null||view.zoom>=1.65||(scenario.demand?.length??0)<100;
            projection.current.stations=detailStops&&layers.stops;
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
                if(focus==null&&layers.numbers){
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
            const marker=singleLine ? null : inspected ? [inspected.u,inspected.v] : null;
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
    }, [map, scenario, bounds, routeById, view, layers, focus, stopFocus, unsupported,inspected,drawer,showLayers]);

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
            consider(x(u,v),y(u,v),{u,v,caption:fill(text("pointCounts"),{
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
                !singleLine&&h("button",{type:"button",className:"dbl-map-button dbl-layer","aria-pressed":layers.numbers,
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
                    "aria-keyshortcuts":"ArrowLeft ArrowRight ArrowUp ArrowDown Enter Shift+Enter",
                    title:text("mapInspectKey"),
                    onKeyDown: event => {
                        const movement = { ArrowLeft: [44,0], ArrowRight: [-44,0], ArrowUp: [0,44], ArrowDown: [0,-44] }[event.key];
                        if (movement) { event.preventDefault(); event.stopPropagation(); pan(...movement); }
                        if(event.key==="Enter"&&!singleLine&&!scenario.demandUpdating){
                            const projected=projection.current;
                            const surface=canvas.current;
                            if(!projected||!surface)return;
                            const shown=(projected.demand??[]).filter(([x,z,served,missed])=>{
                                const a=projected.x(x,z),b=projected.y(x,z);
                                return ((layers.served&&served>0)||(layers.gaps&&missed>0))&&
                                    a>=0&&a<=surface.clientWidth&&b>=0&&b<=surface.clientHeight;
                            });
                            if(!shown.length)return;
                            event.preventDefault(); event.stopPropagation();
                            const index=shown.findIndex(([x,z])=>x===inspected?.u&&z===inspected?.v);
                            const next=index<0?(event.shiftKey?shown.length-1:0):(index+(event.shiftKey?-1:1)+shown.length)%shown.length;
                            const [u,v,served,missed]=shown[next];
                            setInspected({u,v,caption:fill(text("pointCounts"),{served:formatNumber(served),missed:formatNumber(missed)})});
                        }
                    },
                    onWheel: event => { event.preventDefault(); event.stopPropagation(); resize(event.deltaY < 0 ? 1.16 : 1 / 1.16,event); }
                })
                : h("div", { className: "dbl-map-placeholder" },
                    h(TransitMark, { large:true }),
                    h("h3", null, text(unsupported ? "mapUnavailable" : busy ? "loading" : "startGuide")),
                    !busy && !unsupported && h("div",{className:"dbl-welcome"},
                        h("p",{className:"dbl-note"},text(noTrips?"noDataTip":"welcomeB"))))),
        bounds && h("div", { className: "dbl-map-caption dbl-map-status","aria-live":"polite" },
            h("span",null,!singleLine&&scenario.demandUpdating ? text("mapUpdating") : inspected ? inspected.caption : singleLine ? text("mapFocusHint") :
                showExisting ? text("existingMapHint") : text("mapDragHint")),
            !singleLine&&(layers.served||layers.gaps)&&h("div",{className:"dbl-map-legend"},
                layers.served&&h("span",null,h("i",{style:{backgroundColor:"#70dda2"}}),text("mapCovered")),
                layers.gaps&&h("span",null,h("i",{style:{backgroundColor:"#ffa459"}}),text("mapMissed")))));

}

function BaselineComparison({scenario,text,observed,showScope=false}) {
    if(!Number.isFinite(scenario.baselineLines)) return null;
    const format=value=>Number.isFinite(value) ? (observed
        ? text.number(value)+(showScope?" · "+text.number(value*100/scenario.recorded,1)+"%":"")
        : text.number(value,1)+"%") : "—";
    return h("section",{className:"dbl-baseline"},
        h("div",{className:"dbl-between"},
            h("strong",null,text("comparison")),
            h("span",{className:"dbl-muted"},text(observed?"records":"weightedRate"))),
        h("div",{className:"dbl-between"},
            h("span",null,text("oldNet")+" "+format(observed?scenario.baselineCovered:scenario.baselineWeighted)),
            h("strong",null,text("newNet")+" "+format(observed?scenario.combinedCovered:scenario.combinedWeighted))),
        observed && h("div",{className:scenario.lost>0?"dbl-route-warning":"dbl-gain"},
            fill(text("delta"),{gained:text.number(scenario.gained),lost:text.number(scenario.lost)})),
        showScope&&h("p",{className:"dbl-note"},fill(text("baseline"),scenario)),
        Number.isFinite(scenario.predictedTransfers) && h("div",{className:"dbl-transfer-forecast"},
            h("strong",null,fill(text("transferForecastCount"),{n:text.number(scenario.predictedTransfers)})),
            h("p",{className:"dbl-note"},text("transferForecastHelp"))),
        scenario.duplicated>0 && h("p",{className:"dbl-route-warning"},fill(text("duplicated"),scenario)));
}

function PlanCoverage({ scenario, text, total, picked, showHeader, hideComparison }) {
    const [expanded, setExpanded] = useState(false);
    const available = scenario.token && Number.isFinite(scenario.weighted);
    const observed = scenario.recorded > 0;
    const percent = observed ? (100 * scenario.covered / scenario.recorded) : scenario.weighted;
    return h("section", { className: "dbl-summary" },
        showHeader&&h("div", { className:"dbl-stats" },
            h("div", {className:"dbl-stat dbl-stat--main"},
                h("span", null, text(observed || !available ? "planRate" : "weightedRate")),
                h("strong", null, available ? text.number(percent,1) + "%" : "…")),
            h("div", {className:"dbl-stat"}, h("span",null,text("picked")), h("strong",null,picked)),
            h("div", {className:"dbl-stat"}, h("span",null,text("offered")), h("strong",null,total))),
        available ? h("div", {className:"dbl-score"},
            h("p",{className:"dbl-measure-explain"},text("coverageDefinition")),
            showHeader&&h("div",{className:"dbl-score-track"},h("div",{className:"dbl-score-fill",style:{width:Math.max(0,Math.min(100,percent))+"%"}})),
            h("div",{className:"dbl-between"},
                h("span",{className:"dbl-total"},observed
                    ? fill(text("covered"),{covered:text.number(scenario.covered),recorded:text.number(scenario.recorded)})
                    : fill(text("evaluatedPairs"), {covered:scenario.coveredPairs,total:scenario.pairs})),
                h("button",{type:"button",className:"dbl-text-action","aria-expanded":expanded,
                    onClick:()=>setExpanded(!expanded)},buttonLabel(text("tileDetails")))),
            showHeader && Number.isFinite(scenario.day) && h("p",{className:"dbl-fleet-summary"},fill(text("chosenFleet"),scenario)),
            !hideComparison&&h(BaselineComparison,{scenario,text,observed}),
            expanded && h("div",{className:"dbl-breakdown"},
                !hideComparison && Number.isFinite(scenario.baselineLines) && h("p",{className:"dbl-note"},fill(text("baseline"),scenario)),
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

function lineLabel(row,text) {
    const number=fill(text("lineNumber"),{n:row.number||"—"});
    const name=row.name;
    return name&&name!==number?name+" · "+number:number;
}

function lineEnds(item,text) {
    if(item.roadTitle)return item.roadTitle;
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
        return route && [id+1,route.proposedName,route.hubName,...(route.streets??[]),...route.stops.map(stop=>stop.name)]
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
            const kind=text(item.hub?"hubRoute":item.Connector?"longRoute":item.Express?"expressRoute":
                item.Feeder?"feederRoute":"trunkRoute")+(item.hubName?" · "+item.hubName:"");
            return h("div", { key:id, "data-dbl-route":String(id) },
                h("div", { className:"dbl-route-row"+(active?" dbl-row-expanded":"")+(effect?" dbl-with-impact":"") },
                    h("button", { type: "button", className: "dbl-route-item", "aria-pressed": active,
                    disabled:!!editing, style: { borderLeftColor: routeColor(id) }, onClick: () => onFocus(active ? null : id) },
                    h("div",{className:"dbl-route-label"},
                    h("strong", { className: "dbl-button-label" }, item.proposedName || fill(text("routeName"), { count: id + 1 })),
                    h("span",{className:"dbl-ends"},item.proposedName?fill(text("candidateNumber"),{n:id+1})+" · "+kind:kind),
                    !item.proposedName&&h("span",{className:"dbl-ends"},
                        item.hub&&scenario.roadNaming===undefined?lineEnds(item,text):
                            text(scenario.roadNaming===true?"roadNameUnavailable":"plannedNumber")),
                    h("span", { className: "dbl-button-label dbl-distance" }, fill(text("routeFacts"), { stops: item.stops.length, cycle: text.number((item.cycleMeters ?? 0) / 1000,1) })),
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

function PlannerSidebar({ children, text, drawer = false, resetKey, scrollRemember }) {
    const scroller = useRef(null);
    const rail = useRef(null);
    const drag = useRef(null);
    const [thumb, setThumb] = useState({ height: 100, top: 0 });
    useEffect(() => {
        if (scroller.current) scroller.current.scrollTop = scrollRemember?.[resetKey] ?? 0;
    }, [resetKey,scrollRemember]);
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
        h("div", { className: "dbl-sidebar-scroll", ref: scroller, tabIndex: 0, onScroll:()=>{if(scrollRemember)scrollRemember[resetKey]=scroller.current.scrollTop;updateThumb();},
            onClick: () => requestAnimationFrame(updateThumb) }, children),
        h("div", { className: "dbl-scroll-rail", style:{opacity:thumb.height<100?1:0}, ref: rail, tabIndex: thumb.height < 100 ? 0 : -1,
            role: "scrollbar", "aria-label": text("scrollPanel"), "aria-orientation": "vertical",
            "aria-valuemin": 0, "aria-valuemax": 100,
            "aria-valuenow": thumb.height < 100 ? Math.round(100 * thumb.top / (100 - thumb.height)) : 0,
            onKeyDown: scrollKey, onMouseDown: beginDrag },
            h("div", { className: "dbl-scroll-thumb", style: { top: thumb.top + "%", height: thumb.height + "%" } })));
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

function TrialPanel({text,row=null,disabled=false,close=null}) {
    const config=readState(useValue(automationBinding),{});
    const current=readState(useValue(stateBinding),{});
    const scenario=readState(useValue(previewScenarioBinding),{});
    const [discard,setDiscard]=useState(null);
    const [showOther,setShowOther]=useState(false);
    const e=config.evolution;
    if(!e)return null;
    const offer=e.offer;
    const members=offer?.members??(e.building?e.buildMembers:e.members)??[];
    const member=row ? members.find(m=>m.key===row.key&&m.version===row.version) : members[0];
    if(row && (offer||e.kind||e.building) && !member)
        return h("section",{className:"dbl-trial"},h("h3",null,text("evolutionHeading")),
            h("p",null,fill(text("pendingElsewhere"),{n:(offer?.oldNumbers||e.oldNumbers||[]).join(" / ")||"—"})),
            h(Action,{"aria-expanded":showOther,onClick:()=>setShowOther(!showOther)},text("reviewCurrentTrial")),
            showOther&&h(TrialPanel,{text,close}));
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
    return h("section",{className:"dbl-trial"},
        h("h3",null,trial?text("kind"+e.kind)+"  ·  "+text(e.automatic?"trialAuto":"trialHuman"):text("evolutionHeading")),
        row&&!trial&&!offer&&h("p",null,text("trialIntro")),
        row&&!trial&&!offer&&config.trialInspectionBlocked&&h("div",{className:"dbl-trial-stat"},
            h("p",null,text("draftBlock")),
            current.manualDraft&&scenario.token&&(discard===scenario.token?h("div",{className:"dbl-inline"},
                h(Action,{onClick:()=>setDiscard(null)},text("keepPreview")),
                h(Action,{tone:"danger",onClick:()=>{setDiscard(null);trigger(group,"discardPreview",scenario.token);}},text("discardPreview"))) :
                h(Action,{onClick:()=>setDiscard(scenario.token)},text("discardPreview")))),
        row&&!trial&&h("div",{className:"dbl-inline"},[1,2,3,4].map(k=>h(Action,{key:k,disabled:disabled||e.working||!!offer||config.trialInspectionBlocked,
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
            h(Action,{disabled:!member||current.busy,onClick:()=>send("review")},text("reviewNow")),
            !e.locked&&e.automatic&&h(Action,{onClick:()=>send("hold")},text("holdNow")),
            !e.locked&&!e.automatic&&canDelegate&&e.message!=="shortTrialBaseline"&&
                h(Action,{onClick:()=>send("delegate")},text("delegateNow")),
            h("span",{role:"status"},e.reviewCount>0?fill(text("trialReviewed"),{n:e.reviewCount}):null)),
        trial&&current.pendingSwap&&h(SwapReview,{state:current,text,local:true}));
}

function PendingDecision({text,state,scope}){
    const e=readState(useValue(automationBinding),{}).evolution;
    const hasTrial=!!e?.kind;
    const hasWork=hasTrial||!!e?.offer||!!e?.building;
    if(!state.pendingSwap&&!hasWork)return null;
    const numbers=(e?.offer?.oldNumbers??e?.oldNumbers??[]).filter(Boolean).join(" / ");
    const label=text(hasTrial?"pendingTrialDecision":"pendingLineChange")+(numbers?" · "+numbers:"");
    return h("div",{className:"dbl-pending-decision"},h(Fold,{
        key:[scope,state.cityEpoch,state.swapRevision,hasTrial?e.trialId:e?.offer?.token??e?.buildId].join("/"),label
    },h("div",{className:"dbl-pending-content"},
        hasWork&&h(TrialPanel,{text}),
        state.pendingSwap&&!hasTrial&&h(SwapReview,{state,text}))));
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
function CityPage({config,text,epoch,busy,tab,inspect,additions}){
    const o={peakLimit:Math.max(30,config.operations.threshold*2),queueLimit:10,...config.operations};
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
    const disabled=busy;
    const item=(label,content)=>h("div",{className:"dbl-op-row"},h("strong",null,text(label)),content);
    const pick=(labels,value,onPick,off=disabled)=>h(Pick,{text,labels,value,onPick,disabled:off});
    const num=s=>/^[0-9]+$/.test(String(s).normalize("NFKC").trim())?Number(String(s).normalize("NFKC").trim()):NaN;
    const input=(label,v,set)=>h("input",{"aria-label":text(label),className:"dbl-search dbl-op-input",value:v,
        type:"text",inputMode:"numeric",onChange:e=>set(e.currentTarget.value),onInput:e=>set(e.currentTarget.value)});
    const action=(label,onClick,off,tone="primary")=>h(Action,{tone,onClick,disabled:off},text(label));
    function criteriaValue(key) {
        const value=String(draft[key]??o[key]).normalize("NFKC").trim();
        return num(["threshold","peakLimit","queueLimit"].includes(key)?value.replace(/%$/,"").trim():value);
    }
    useEffect(()=>{
        edit(current=>{
            const next={...current};
            for(const key of ["hours","protection","threshold","peakLimit","queueLimit"]){
                if(!(key in current))continue;
                const value=String(current[key]).normalize("NFKC").trim();
                if(num(["threshold","peakLimit","queueLimit"].includes(key)?value.replace(/%$/,"").trim():value)===o[key])delete next[key];
            }
            return Object.keys(next).length===Object.keys(current).length?current:next;
        });
    },[o.hours,o.protection,o.threshold,o.peakLimit,o.queueLimit]);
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
                busy&&tip(text("lineBusy")),
                o.confirming>0&&tip(text("bulkFarePending")),
                !o.max&&tip(text("bulkFareUnavailable")),
                rows.some(r=>r.inTrial)&&tip(text("bulkFareTrial")),
                candidates.length>0&&h("p",{className:"dbl-op-list"},candidates.slice(0,24).map(r=>lineLabel(r,text)).join(" · ")+(candidates.length>24?" …":"")),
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
                o.held>0&&tip(f("capacityCount",{n:o.held})),
                o.sampled&&tip(gap?f("opsNeedMore",{n:gap}):text("opsSupplyOk"))));
    }else{
        const low=rows.filter(r=>r.ops?.low&&r.owned).sort((a,b)=>a.ops.mean-b.ops.mean||a.number-b.number);
        const criteria={hours:criteriaValue("hours"),protection:criteriaValue("protection"),threshold:criteriaValue("threshold"),peakLimit:criteriaValue("peakLimit"),queueLimit:criteriaValue("queueLimit")};
        const valid=[["hours",6,168],["protection",0,168],["threshold",1,100],["peakLimit",0,100],["queueLimit",0,100]].every(([key,min,max])=>
            criteria[key]>=min&&criteria[key]<=max);
        const changed=Object.keys(criteria).some(key=>criteria[key]!==o[key]);
        const field=(label,key)=>item(label,h("div",{className:"dbl-criterion"},
            input(label,draft[key]??String(o[key]),value=>edit(current=>({...current,[key]:value}))),
            h("span",null,key==="hours"||key==="protection"?text("gameHoursUnit"):"%")));
        contents=h("div",{className:"dbl-duo dbl-adjust"},
            additions,
            sheet(h("div",{className:"dbl-between dbl-adjust-title"},
                    title(text("lowUseLines")),h("strong",{className:"dbl-counter"},text.number(low.length))),
                pick(reviewLevels,o.review,v=>send("review",v),busy),
                tip(text("opsLow"+o.review)),
                tip(f("opsCriteria",{h:o.hours,p:o.protection,v:o.threshold})),
                h(Fold,{label:text("opsTune")},
                    field("opsWindow","hours"),field("opsGrace","protection"),field("avgLoadBelow","threshold"),
                    field("peakLoadBelow","peakLimit"),field("queueSampleRule","queueLimit"),tip(text("opsHourBounds")),tip(text("opsHourHint")),
                    busy&&tip(text("lineBusy")),
                    !valid&&tip(text("reviewInvalid")),
                    !busy&&valid&&!changed&&tip(text("reviewUnchanged")),
                    action("opsSaveReview",()=>trigger(group,"cityOperations",JSON.stringify({
                        epoch, action:"reviewCriteria", ...criteria
                    })),!valid||busy||!changed)),
                (o.review===3||o.withdraw||rows.some(r=>r.ops?.mode===3))&&h("div",{className:"dbl-op-alert"},
                    title(text("opsAutoRemove")),tip(text("opsRemoveNote")),
                    o.withdraw?action("opsOff",()=>send("withdraw",0),busy,"secondary"):
                    confirm==="remove"?h("div",{className:"dbl-inline"},action("cancel",()=>setConfirm(null),false,"secondary"),
                        action("opsAllow",()=>send("withdraw",1),disabled,"danger")):
                    action("opsOn",()=>setConfirm("remove"),disabled,"secondary")),
                !low.length&&tip(text("opsNone")),
                low.map(r=>h("div",{className:"dbl-review-row",key:r.key+"/"+r.version},
                    h("div",{className:"dbl-between"},h(Action,{onClick:()=>inspect(r)},lineLabel(r,text)),
                        h("span",null,usageText(text,r.ops,o)+" · "+f("sampleQueue",{n:r.ops.queuePercent??0}))),
                    h(Withdrawal,{row:r,text,busy:busy||config.pendingChange||changed,why:busy?"lineBusy":config.pendingChange?"trialWait":changed?"notApplied":null,epoch,alternative:rows.find(candidate=>candidate.key===r.ops.coverKey&&candidate.version===r.ops.coverVersion)}))),
                !!low.length&&tip(text("opsOwnTip"))));
    }
    return h("div",{className:"dbl-op-content"},o.message&&h("p",{className:"dbl-op-result",role:"status"},text(o.message)),contents);
}
function Withdrawal({row,text,busy,epoch,alternative,why}){
    const [answer,setAnswer]=useState(null);
    const m=row.ops;
    const key=[epoch,row.key,row.version,m.coverKey,m.coverVersion].join("/");
    if(m.level===0)return h("span",null,text("opsLow0"));
    if(!m.coverKey||!m.low||m.level<1)return h("span",null,text("opsProtected"));
    if(row.aboard||row.waiting)return h("span",null,text("opsEmpty"));
    return h("div",{className:"dbl-inline"},
        h("span",null,alternative?.name?fill(text("alternativeLineName"),{line:lineLabel(alternative,text)}):fill(text("opsAlternative"),{n:m.cover})),
        why&&h("p",{className:"dbl-note"},text(why)),
        answer!==key?h(Action,{disabled:busy,onClick:()=>setAnswer(key)},text("opsRetire")):
        h("div",{role:"alert"},h("p",null,row.name?fill(text("retireLineName"),{line:lineLabel(row,text)}):fill(text("opsRetireConfirm"),{n:row.number})),
            h(Action,{onClick:()=>setAnswer(null)},text("cancel")),
            h(Action,{tone:"danger",disabled:busy,onClick:()=>{
                setAnswer(null);opsSend(epoch,"withdrawLine",m.coverKey,row,m.coverVersion);
            }},text("confirmAction"))));
}

function LineReview({row,text,epoch,blocked}){
    const o=readState(useValue(automationBinding),{}).operations;
    const m=row.ops;
    if(!o||!m)return null;
    const canRemove=m.coverKey>0&&m.low&&m.level>0;
    return h("div",{className:"dbl-service-block"},
        h("strong",null,text("opsStatus")+" · "+text(reviewLevels[m.level])),
        h("p",null,usageText(text,m,o)),
        h(Pick,{text,labels:["opsUseCity",...reviewLevels],value:m.mode+1,disabled:blocked,onPick:i=>opsSend(epoch,"reviewLine",i-1,row)}),
        h("p",null,text("opsLow"+m.level)),
        m.level===3&&!o.withdraw&&h("p",null,text("opsOnlyReview")),
        m.low&&m.level>0&&h("p",null,canRemove?fill(text("opsAlternative"),{n:m.cover}):text("opsProtected")),
        canRemove&&h("p",null,text(row.aboard||row.waiting?"opsEmpty":"withdrawInReview")),
        ["opBusy","opSaved"].includes(o.message)&&h("p",{role:"status"},text(o.message)));
}
function AutomationSwitch({text,label,enabled,disabled,change}){
    return h("button",{type:"button",className:"dbl-switch",role:"switch","aria-label":text(label),
        "aria-checked":enabled,disabled,onClick:()=>change(!enabled)},buttonLabel(text(enabled?"switchEnabled":"switchDisabled")));
}
function Automation({ text, busy, state,inspect,additions,memory }) {
    const [tab,setTab]=useState(memory.tab ?? 0);
    useEffect(()=>{memory.tab=tab;},[memory,tab]);
    const routes=readState(useValue(operationsBinding),[]);
    const config = readState(useValue(automationBinding), {});
    if (!Number.isInteger(config.fleetMode)) return h("p",{className:"dbl-note"},text("unavailable"));
    function change(key,value) {
        trigger(group,"setAutomation",JSON.stringify({key,value}));
    }
    const planning=config.autoExpand||config.autoSuggest;
    const checks=planning||config.autoRepair||config.operations?.review>1||config.operations?.balance||changeOptions.some(k=>config[k]);
    const stopped=config.paused||config.suspended;
    const fleetLocked=state.busy||config.fleetModeLocked;
    const status=config.paused?"autoStopped":config.suspended?"autoSome":checks||config.fleetMode?"autoLive":"autoOff";
    const time=(n,past)=>!Number.isFinite(n)||n<0?"—":n===0?text(past?"justNow":"clockReady"):
        n<60?fill(text(past?"agoMin":"leftMin"),{n}):fill(text(past?"agoHour":"leftHour"),{hr:Math.floor(n/60),min:n%60});
    function clock(name,when,enabled=true){
        return h("div",{className:"dbl-clock"},h("span",null,text(name)),
            h("strong",null,!enabled?text("timeOff"):stopped&&name!=="clockLast"?text("clockWait"):when));
    }
    const recent=config.recent??[];
    function eventText(event){
        if(event.key==="dispatchChanged")return fill(text(event.key),{n:event.line});
        const row=routes.find(route=>route.key===event.routeKey&&route.version===event.routeVersion);
        return (event.line?(row?lineLabel(row,text):fill(text("lineNumber"),{n:event.line}))+" · ":"")+text(event.key);
    }
    function permission(key){
        const enabled=!!config[key];
        const disabled=state.busy&&!(changeOptions.includes(key)&&enabled&&config.evolution?.building);
        return h("div",{key,className:"dbl-setting-card dbl-permission-"+key+((key==="autoExpand"||changeOptions.includes(key))?" dbl-warn-card":"")},
            h("div",{className:"dbl-setting-editor"},
                h("h3",null,text(key+"Title")),
                h(AutomationSwitch,{text,label:key,enabled,disabled,change:value=>change(key,+value)})),
            h("p",{className:"dbl-setting-description"},text(key+"Help")),
            disabled&&h("p",{className:"dbl-note"},text("lineBusy")),
            ["autoExpand","autoRelocate"].includes(key)&&h("p",{className:"dbl-setting-description"},text("assetAutomationScope")));
    }
    function events(items){
        return items.map((event,i)=>{
            const row=routes.find(r=>r.key===event.routeKey&&r.version===event.routeVersion);
            const proposal=event.key==="suggestReady"&&config.operations;
            const kind=proposal?"Review":/^(autoError|partialPlan|noImprovement|opUnsafe|repeatPlan|newFailed)$/.test(event.key)
                ?"Blocked":/^(repairVerified|additionCreated|dispatchChanged|keptTrial|undoneTrial|opRemoved|pausedNow|resumedNow)$/.test(event.key)
                ?"Done":/^(additionNoBus|additionEmpty)$/.test(event.key)?"Attention":"Observed";
            return h("div",{key:i,className:"dbl-event dbl-log-row"},
                h("span",null,time(event.ago,true)),h("strong",null,eventText(event)),
                h("span",{className:"dbl-log-state dbl-log-"+kind},text("reviewState"+kind)),
                row?h(Action,{onClick:()=>inspect(row)},
                    lineLabel(row,text)):proposal?h(Action,{onClick:()=>setTab(3)},text("reviewSuggestions")):null);
        });
    }
    function history(){
        return h("section",{className:"dbl-sheet dbl-journal"},
            h("div",{className:"dbl-clocks"},
                clock("clockLast",config.lastScan<0?text("noScan"):time(config.lastScan,true)),
                clock("clockNext",time(config.nextScan,false),checks),
                clock("clockPlan",time(config.nextPlan,false),planning)),
            h("h3",null,text("autoHistory")),
            !recent.length&&h("p",{className:"dbl-note"},text("historyNone")),
            events(recent.slice(0,3)),
            recent.length>3&&h(Fold,{label:text("moreEvents"),memory,field:"eventsOpen"},events(recent.slice(3))));
    }
    return h("div",{className:"dbl-studio dbl-auto"},
        h("div",{className:"dbl-auto-top"},
            config.operations&&h(Pick,{text,labels:["opsMain","opsFares","opsFleet","opsReview"],value:tab,onPick:setTab}),
            h("div",{className:"dbl-op-state"+(stopped?" dbl-paused":"")},
                h("span",{"aria-hidden":true},"●"),h("span",null,text(status)),
                typeof config.paused==="boolean"&&h(Action,{tone:config.paused?"primary":"secondary",disabled:state.busy&&!config.evolution?.building,
                    onClick:()=>change("paused",config.paused?0:1)},text(config.paused?"autoResume":"autoPause")))),
        h(PendingDecision,{text,state,scope:tab}),
        !state.pendingSwap&&!config.evolution?.offer&&!config.evolution?.building&&config.evolution?.message&&
            h("p",{className:"dbl-note",role:"status"},text(config.evolution.message)),
        config.paused&&h("p",{className:"dbl-note"},text("deferredAutomation")),
        config.operations&&tab!==0?h(CityPage,{key:tab,tab,config:{...config,pendingChange:state.pendingSwap},additions:tab===3?h("section",{className:"dbl-sheet dbl-extension"},additions,
            h("div",{className:"dbl-growth-options"},["autoSuggest","autoExpand"].map(permission))):null,epoch:state.cityEpoch??0,text,busy,inspect}):h("div",{className:"dbl-op-main"},
        planning&&(state.manualDraft||config.newDemand===false)&&h("p",{className:"dbl-note"},text(state.manualDraft?"autoDraft":"waitNew")),
        h("div",{className:"dbl-duo"},
            h("section",{className:"dbl-sheet dbl-policy"},
                h("div",{className:"dbl-setting-editor"},
                    h("h3",null,text("smartDispatch")),
                    h(AutomationSwitch,{text,label:"smartDispatch",enabled:config.fleetMode===2,disabled:fleetLocked,
                        change:enabled=>change("fleetMode",enabled?2:0)})),
                h("p",{className:"dbl-setting-description"},text("smartDispatchHelp")),
                fleetLocked&&h("p",{className:"dbl-note"},text("fleetToggleLocked"))),
            h("section",{className:"dbl-sheet"},
                h("h3",null,text("permitAuto")),
                permission("autoRepair"),
                h("button",{className:"dbl-go-growth",type:"button",onClick:()=>setTab(3)},
                    h("strong",null,text("opsReview")),h("span",null,text("autoSuggestTitle")+" · "+text(config.autoSuggest?"switchEnabled":"switchDisabled")+"   /   "+text("autoExpandTitle")+" · "+text(config.autoExpand?"switchEnabled":"switchDisabled")+"  ›")),
                h("div",{className:"dbl-auto-changes"},
                    h("h3",null,text("autoChanges")),
                    h("p",{className:"dbl-note"},text("evolutionGuide")),
                    [...changeOptions,"deepDiagnostics"].map(permission)))),
            history()));

}

function serviceIssue(row) {
    if (row.status==="missingAccess") return "missingAccess";
    if (row.status!=="inService") return row.status;
    return row.issue==="sustainedQueue"?"inService":row.issue||"inService";
}

function priority(row) {
    const issue=serviceIssue(row);
    if (["pathBroken","missingAccess"].includes(issue)) return 3;
    if (["noVehicle","capacityHold","noPassengers"].includes(issue)) return 2;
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
    const {operations:city,fleetMode:cityFleetMode}=readState(useValue(automationBinding),{});
    const v=row.service;
    const owned=row.owned===true;
    const pending=row.serviceResult==="servicePending";
    const blocked=busy||row.inTrial||pending;
    const protectedLine=row.locked||row.edited||row.dispatchProtected;
    const external=v.otherFleet||row.manualPolicy&&!v.hasFleetPolicy;
    const fleetMode=row.fleetMode>=0?row.fleetMode:cityFleetMode??row.effectiveMode;
    const priority=row.ops?.priority??-1;
    const keepRelease=v.hasFleetPolicy&&(!owned||protectedLine||external);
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
            h("div",{className:"dbl-between"},
                h("h4",null,text("serviceFleetTitle")),
                owned&&!v.hasFleetPolicy&&h("div",{className:"dbl-inline dbl-line-dispatch-setting"},
                    h("span",null,text("smartDispatch")),
                    h(AutomationSwitch,{text,label:"smartDispatch",enabled:fleetMode===2,
                        disabled:blocked||protectedLine||external,change:enabled=>trigger(group,"manageRoute",
                            JSON.stringify({key:row.key,version:row.version,epoch,action:"fleetMode",value:enabled?2:0}))}))),
            owned&&!v.hasFleetPolicy&&h("p",null,text("smartDispatchHelp")),
            !owned&&h("strong",null,fill(text("fleetReadout"),{count:v.count||"—",actual:row.vehicles})),
            v.canCount&&h("div",{className:"dbl-service-row"},input("count","gameTarget",v.count,external),
                button("saveFixed",!external&&valid(count,v.min,v.max),()=>submit("count",count),"primary")),
            keepRelease&&button("undoTarget",true,()=>submit("releaseCount")),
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
        owned&&row.ops&&city&&h(Fold,{label:text("opsFleetLine")+" · "+text(["opsCost","opsEven","opsRiders","opsNoShare"][priority]||"opsUseCity")},
            h(Pick,{text,labels:["opsUseCity","opsCost","opsEven","opsRiders","opsNoShare"],value:priority+1,disabled:blocked,onPick:i=>opsSend(epoch,"fleetLine",i-1,row)}),
            h("p",null,!city.balance||row.effectiveMode!==2?text("opsNotSharing"):priority===3?text("opsNoShareTip"):
                fill(text("opsTargetLoad"),{n:[80,65,50][priority<0?city.priority:priority]}))),
        owned&&h(Fold,{label:text("planHeading")},
            held ? note(protectedLine?"serviceHold":paused?"planPaused":external?"serviceExternal":"serviceFixed") :
            h("div",{className:"dbl-service-block"},
                note("fleetDayNight"),
                h("div",{className:"dbl-service-row"},input("day","dayCount",row.day),input("night","nightCount",row.night)),
                !canPlan&&note("lineRange",{min:1,max:row.maxPlan}),
                h("div",{className:"dbl-inline"},button("savePlan",canPlan,()=>submit("plan",day,night),"primary"),
                    button("saveAdaptive",canPlan,()=>submit("adaptivePlan",day,night))))));
}

function RouteControl({row, text, busy, trialPending, canLocate,drafts,section,setSection}) {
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
    const title=lineLabel(row,text);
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
            issue!=="inService"&&h("p",null,text(issue+"Tip")),
            row.issueLeg>0&&h("strong",null,fill(text("fault"),{leg:row.issueLeg})),
            row.failed>0&&h("p",null,fill(text("brokenLeg"),row)),
            row.repairState&&h("strong",null,text(row.repairState)),
            tracking&&row.effectiveMode===2&&target<row.target&&
                h("p",null,text((row.ops?.desired??0)>target?"fleetSharedLower":"quietCut")),
            owned&&h("p",null,fill(text(tracking?"currentPlan":"baseOnly"),{base:row.target,target})),
            tracking&&gap>0&&h("p",null,fill(text("underFleet"),{gap})),
            h("div",{className:"dbl-access-line"},fill(text("accessBrief"),{access:row.access??"—",stops:row.stops??"—",boarding:row.boarding??"—"}))),
        history.length>0&&h(PassengerPlot,{text,values:history,step:11.25,bars:true}),
        owned&&row.manualPolicy&&h("p",{className:"dbl-route-warning"},text("gamePolicy"))),
        section==="service"&&row.service&&h(ServiceEditor,{row,text,busy,paused,epoch,drafts}),
        row.inTrial&&section!=="trial"&&h(Action,{onClick:()=>setSection("trial")},text("reviewCurrentTrial")),
        section==="trial"&&owned&&h("div",{className:"dbl-service-anchor"},
            (suspended||row.manualPolicy||busy)&&h("p",{className:"dbl-route-warning"},
                text(busy?"lineBusy":suspended?"serviceHold":"serviceFixed")),
            h(TrialPanel,{text,row,close:canLocate,disabled:busy||suspended||row.manualPolicy||trialPending})),
        section==="actions"&&owned&&Number.isInteger(row.version)&&h("div",{className:"dbl-line-control"},
            suspended&&h("p",{className:"dbl-note"},text(row.locked?"lockedLine":"editedLine")),
            row.ops&&h(LineReview,{row,text,epoch,blocked:busy||row.inTrial}),
            h("div",{className:"dbl-between"},h("h3",null,text("lineActions")),
                h("button",{type:"button",className:"dbl-text-action",onClick:()=>setSection("overview")},buttonLabel(text("jumpBack")))),
            (busy||row.inTrial)&&h("p",{className:"dbl-note"},text(busy?"lineBusy":"lineTrial")),
            task("repair","repairNote",()=>command("repair"),busy||suspended||row.inTrial),
            task(row.locked?"unlock":"lock",row.locked?"unlockNote":"lockNote",()=>command("locked",row.locked?0:1),busy),
            row.edited&&task("acceptEdits","editExplain",()=>setConfirm("acceptEdits"),busy),
            task("transfer",trialPending?"trialWait":"releaseHelp",()=>setConfirm("release"),busy||trialPending,true),
            confirm&&h("div",{className:"dbl-draft-card",role:"alert",ref:prompt},
                h("p",{className:"dbl-route-warning"},title+" · "+text(confirm==="release"?"releaseHelp":"editExplain")),
                h("div",{className:"dbl-inline"},
                    h(Action,{onClick:()=>setConfirm(null)},text("cancel")),
                    h(Action,{tone:"danger",disabled:busy,onClick:()=>command(confirm)},text(confirm==="release"?"confirmRelease":"confirmEdits"))))));
}

// Samples are ordered from oldest to newest. Relative times avoid assigning
// fictitious wall-clock timestamps to earlier simulation frames.
function PassengerPlot({values,step,text,bars=false,clock}) {
    const canvas=useRef(null), geometry=useRef(null);
    const [cursor,setCursor]=useState(null);
    const end=values.length-1;
    const selected=cursor==null ? end : Math.max(0,Math.min(end,cursor));
    const unit=text(bars?"personUnit":"boardingUnit");
    const title=text(bars?"loadTrend":"boardingHeading");
    const teal="#60e3c1", amber="#ffbd75";
    function elapsed(index){
        const minutes=Math.round((end-index)*step);
        if(clock)return bucketTime(clock,minutes,step);
        if(!minutes)return text("lastSample");
        return minutes<60 ? fill(text("agoMin"),{n:text.number(minutes)}) :
            fill(text("agoHour"),{hr:Math.floor(minutes/60),min:text.number(minutes%60)});
    }
    const label=bars ? text("stationQueue")+" "+text.number(values[selected].waiting)+" · "+
        text("boardCount")+" "+text.number(values[selected].aboard) : text.number(values[selected]);
    useEffect(()=>{
        const surface=canvas.current;
        function paint(){
            const width=Math.floor(surface.clientWidth),height=Math.floor(surface.clientHeight);
            if(width<90||height<60)return;
            const ctx=surface.getContext("2d");
            if(!ctx)return;
            surface.width=width;surface.height=height;
            const peak=Math.max(1,...values.map(v=>bars?Math.max(v.waiting??0,v.aboard??0):v));
            const rows=bars?2:4;
            const power=Math.pow(10,Math.floor(Math.log10(peak/rows)));
            const increment=Math.max(1,Math.ceil(peak/rows/power)*power), ceiling=increment*rows;
            const size=Math.max(10,Math.min(15,Math.round(width/65)));
            ctx.font=size+"px sans-serif";
            const left=Math.ceil(ctx.measureText(text.number(ceiling)).width)+17, right=width-(clock?38:22);
            const top=12,bottom=height-size-18-(clock?size+4:0);
            const spacing=(right-left)/Math.max(1,bars?values.length:end);
            const x=i=>left+spacing*(i+(bars||!end?0.5:0));
            const y=value=>bottom-(bottom-top)*value/ceiling;
            geometry.current={start:x(0),spacing};
            function rule(x1,y1,x2,y2,color){
                ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
                ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke();
            }
            ctx.textAlign="right";ctx.fillStyle="#b6cede";
            for(let i=0;i<=rows;i++){
                const py=y(increment*i);
                rule(left,py,right,py,i?"#294557":"#527084");
                ctx.fillText(text.number(increment*i),left-8,py+size*.34);
            }
            const labels=Math.max(1,Math.floor((right-left)/(clock?92:78)));
            ctx.textAlign="center";
            const marks=[];
            if(gameStamp(clock,0)){
                const span=end*step;
                const interval=[60,180,360,720,1440,2880,4320,7200,14400].find(v=>v>=span/labels)??14400;
                const now=Math.floor(clock.end*1440/262144);
                for(let ago=((now%interval)+interval)%interval;ago<=span;ago+=interval)marks.unshift(end-ago/step);
                if(!marks.length)marks.push(end);
            }else{
                const ticks=Math.min(end,labels);
                for(let n=0;n<=ticks;n++)marks.push(ticks?Math.round(end*n/ticks):end);
            }
            let lastDate="";
            for(const i of marks){
                const minutes=Math.round((end-i)*step);
                const when=gameStamp(clock,minutes);
                if(when){
                    ctx.fillStyle="#d4ecf5";
                    ctx.fillText(when.time,x(i),bottom+size+6);
                    if(lastDate!==when.date){
                        ctx.fillStyle="#83b9c9";
                        ctx.fillText(when.date,x(i),height-4);
                        lastDate=when.date;
                    }
                }else{
                    const stamp=minutes?"−"+Math.floor(minutes/60)+":"+String(minutes%60).padStart(2,"0"):"0";
                    ctx.fillText(stamp,x(i),height-4);
                }
            }
            if(bars){
                const bar=Math.min(26,spacing*.33);
                values.forEach((v,i)=>{
                    ctx.globalAlpha=i===selected?1:0.76;
                    ctx.fillStyle=amber;ctx.fillRect(x(i)-bar-1,y(v.waiting??0),bar,bottom-y(v.waiting??0));
                    ctx.fillStyle=teal;ctx.fillRect(x(i)+1,y(v.aboard??0),bar,bottom-y(v.aboard??0));
                    if(i===selected)rule(x(i)-bar-1,bottom+2,x(i)+bar+1,bottom+2,"#ffffff");
                });
                ctx.globalAlpha=1;
            } else {
                const trace=()=>{
                    ctx.beginPath();ctx.moveTo(x(0),y(values[0]));
                    for(let i=1;i<=end;i++)ctx.lineTo(x(i),y(values[i]));
                };
                trace();ctx.lineTo(x(end),bottom);ctx.lineTo(x(0),bottom);ctx.closePath();
                if(ctx.createLinearGradient){
                    const tint=ctx.createLinearGradient(0,top,0,bottom);
                    tint.addColorStop(0,"rgba(65,228,190,0.38)");tint.addColorStop(1,"rgba(65,228,190,0.02)");
                    ctx.fillStyle=tint;
                } else ctx.fillStyle="rgba(65,228,190,0.15)";
                ctx.fill();
                trace();ctx.strokeStyle=teal;ctx.lineJoin="round";ctx.lineWidth=2.5;ctx.stroke();
                rule(x(selected),top,x(selected),bottom,"#74a3ae");
                values.forEach((v,i)=>{
                    if(spacing<13&&i!==selected)return;
                    ctx.beginPath();ctx.arc(x(i),y(v),i===selected?5:2.3,0,2*Math.PI);
                    ctx.fillStyle=i===selected?"#ffffff":teal;ctx.fill();
                    ctx.strokeStyle="#102934";ctx.lineWidth=1.5;ctx.stroke();
                });
            }
        }
        const id=requestAnimationFrame(paint);
        window.addEventListener("resize",paint);
        return ()=>{cancelAnimationFrame(id);window.removeEventListener("resize",paint);};
    },[values,selected,text,bars,clock,step]);
    function point(event){
        const g=geometry.current;
        if(g?.spacing>0)setCursor(Math.round((event.clientX-canvas.current.getBoundingClientRect().left-g.start)/g.spacing));
    }
    const description=elapsed(selected)+" · "+label+" "+unit;
    return h("div",{className:"dbl-plot"+(bars?" dbl-load-plot":"")},
        h("div",{className:"dbl-plot-head"},
            bars&&h("strong",null,title),
            bars&&h("span",null,fill(text("sampleClock"),{n:text.number(step)})),
            h("strong",{className:"dbl-plot-value"},description)),
        h("canvas",{className:bars?"dbl-route-samples":"dbl-boarding-chart",ref:canvas,tabIndex:0,role:"img","aria-label":title+" · "+description,
            onMouseMove:point,onClick:point,onMouseLeave:()=>setCursor(null),onBlur:()=>setCursor(null),
            onKeyDown:e=>{
                if(e.key==="Home"||e.key==="End"){e.preventDefault();setCursor(e.key==="Home"?0:end);return;}
                if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
                e.preventDefault();setCursor(Math.max(0,Math.min(end,selected+(e.key==="ArrowLeft"?-1:1))));
            }}),
        h("div",{className:"dbl-plot-key"},
            bars&&h("span",{style:{color:amber}},"■ "+text("stationQueue")),
            bars&&h("span",{style:{color:teal}},"■ "+text("boardCount")),
            h("span",null,clock?text("clockAxis"):text("plotTime")+" (h:mm)")));
}

// The last complete bucket ends at the native statistics frame, even while paused.
function gameStamp(clock,minutes){
    if(!clock||!(clock.days>0)||!Number.isFinite(clock.end)||!Number.isInteger(clock.year))return null;
    const total=Math.floor(clock.end*1440/262144)-minutes;
    const day=Math.floor(total/1440);
    const within=total-day*1440;
    const year=clock.year+Math.floor(day/clock.days);
    const month=1+Math.floor((day-Math.floor(day/clock.days)*clock.days)*12/clock.days);
    const two=n=>String(n).padStart(2,"0");
    const time=two(Math.floor(within/60))+":"+two(within%60);
    const date=year+"/"+two(month);
    return {day,time,date,full:date+"  "+time};
}
function bucketTime(clock,ago,step){
    const end=gameStamp(clock,ago);
    if(!end)return "";
    const start=gameStamp(clock,ago+step);
    return (start.day===end.day?start.full+" – "+end.time:start.full+" – "+end.full);
}
function LiveTravel({text}){
    const data=readState(useValue(liveTravelBinding),{});
    useEffect(()=>{
        trigger(group,"watchLiveTravel",true);
        return ()=>trigger(group,"watchLiveTravel",false);
    },[]);
    if(!Number.isFinite(data.travelers))
        return h("p",{className:"dbl-note",role:"status"},text("liveTravelLoading"));
    const partial=data.complete===false;
    const share=Number.isFinite(data.onBus)&&data.travelers>0&&(!partial||data.onBus>0)?data.onBus/data.travelers:null;
    const percent=share===null?"—":share===0?"0%":share<0.001?"<0.1%":text.number(share*100,1)+"%";
    const when=gameStamp(data.clock,0);
    function count(key,n){
        return h("div",{className:"dbl-rider-group"},h("span",null,text(key)),
            h("strong",null,Number.isFinite(n)?text.number(n)+" "+text("peopleUnit"):"—"));
    }
    return h("section",{className:"dbl-travel-share"},
        h("div",{className:"dbl-live-counts"},
            h("span",null,text(partial?"confirmedBusShare":"liveShare")),
            h("strong",null,percent),
            when&&h("span",null,fill(text("liveSample"),{time:when.full}))),
        h("div",{className:"dbl-live-counts dbl-live-detail"},
            count("travelersNow",data.travelers),count(partial?"confirmedBusRiders":"busNow",data.onBus),
            share!==null&&h("div",{className:"dbl-report-track","aria-hidden":true},
                h("div",{style:{width:share*100+"%"}}))),
        h("p",{className:"dbl-note"},text("liveShareFormula")),
        partial&&h("p",{className:"dbl-note",role:"status"},text("liveTravelPartial")));
}
function ReportRecord({data,text,card,inspect}){
    const [previous,day]=(data.lastDay?.length===2?data.lastDay:[null,data.lastDay?.[0]]);
    const diff=Number.isFinite(day)&&Number.isFinite(previous)?day-previous:NaN;
    const values=data.native??[],people=values.reduce((a,b)=>a+b,0);
    const visitors=(data.visitors?.native??[]).reduce((a,b)=>a+b,0);
    const share=people?visitors/people:0;
    function group(name,value,ratio){
        return h("div",{className:"dbl-rider-group"},h("span",null,text(name)),
            h("strong",null,text.number(value)+" "+text("boardingUnit")),
            h("span",null,text.number(ratio*100,1)+"%"));
    }
    return h("div",{className:"dbl-report-body"},
        h(LiveTravel,{text}),
        h("p",{className:"dbl-note"},text("boardingScope")),
        h("div",{className:"dbl-readings"},card("best45",data.peak,data.peak>0?bucketTime(data.clock,data.peakAgo*45,45):null),
            card("dayTotal",day),card("dayDelta",diff)),
        h("div",{className:"dbl-split"},
            h("div",{className:"dbl-between"},h("h3",null,text("sourceSplit")),
                h("span",null,bucketTime(data.clock,0,45*values.length))),
            people>0&&data.visitors?.native?.length===values.length?h("div",{className:"dbl-composition"},
                h("div",{className:"dbl-report-track"},h("div",{style:{width:(1-share)*100+"%"}})),
                group("localRiders",people-visitors,1-share),group("guestRiders",visitors,share)):
                h("p",{className:"dbl-note"},text("boardingNoData"))),
        h(RankView,{text,inspect}));
}
function RankView({text,inspect}){
    const lines=readState(useValue(operationsBinding),[]);
    const [ascending,setAscending]=useState({});
    function ranking(key,title){
        const reverse=!!ascending[key];
        const ranked=[...lines].sort((a,b)=>(reverse?1:-1)*((a[key]??0)-(b[key]??0))||a.number-b.number);
        const maximum=(reverse?ranked[ranked.length-1]?.[key]:ranked[0]?.[key])??0;
        return h("section",{className:"dbl-sheet dbl-rank-"+key},
            h("div",{className:"dbl-between dbl-rank-title"},
                h("h3",null,text(title)+" · "+text("personUnit")),
                lines.length>0&&h(Action,{"aria-pressed":reverse,
                    onClick:()=>setAscending({...ascending,[key]:!reverse})},text(reverse?"rankAscending":"rankDescending"))),
            ranked.map((row,i)=>{
                const count=row[key]??0;
                return h("button",{className:"dbl-rank",type:"button",key:row.key+"/"+row.version,onClick:()=>inspect(row)},
                    h("span",null,i+1),h("strong",null,lineLabel(row,text)),
                    h("span",{className:"dbl-report-track","aria-hidden":true},
                        h("span",{style:{width:(maximum>0?count/maximum*100:0)+"%"}})),
                    h("strong",null,text.number(count)));
            }));
    }
    return h("section",{className:"dbl-all-ranks"},
        h("h3",null,text("allRiderLines")+" · "+text.number(lines.length)),
        lines.length?h("div",{className:"dbl-duo"},ranking("aboard","boardCount"),ranking("waiting","stationQueue")):
            h("p",{className:"dbl-note"},text("emptyFleet")));
}
function OperationsReport({text,inspect,memory}) {
    useEffect(()=>{
        trigger(group,"watchReport",true);
        return ()=>trigger(group,"watchReport",false);
    },[]);
    const data=readState(useValue(passengerSeriesBinding),{});
    const [period,setPeriod]=useState(memory.period ?? "native");
    const [view,setView]=useState(memory.view === 1 ? 1 : 0);
    useEffect(()=>{memory.period=period;memory.view=view;},[memory,period,view]);
    const values=data[period]??[];
    const step={native:45,three:180,six:360}[period];
    const latest=values[values.length-1];
    const change=latest-values[values.length-2];
    const card=(name,n,extra)=>h("div",{className:"dbl-reading"},h("span",null,text(name)),
        h("strong",null,((name==="sampleDelta"||name==="dayDelta")&&n>0?"+":"")+text.number(n)),
        Number.isFinite(n)&&h("span",null,text("boardingUnit")),extra&&h("span",{className:"dbl-record-date"},extra));
    return h("section",{className:"dbl-report"},
        h("div",{className:"dbl-report-head"},
            h(Pick,{text,labels:["ridershipView","recordsView"],value:view,onPick:setView}),
            view===0&&h("div",{className:"dbl-inline"},["native","three","six"].map((key,i)=>
                h(Action,{key,"aria-pressed":period===key,onClick:()=>setPeriod(key)},
                    i?fill(text("opsHour"),{n:i*3}):text("nativeSample"))))),
        view===1?h(ReportRecord,{data,text,card,inspect}):
        values.length?h("div",{className:"dbl-report-body"},
            h("div",{className:"dbl-between dbl-report-title"},h("h3",null,text("boardingHeading")),
                h("span",null,bucketTime(data.clock,0,values.length*step))),
            h("div",{className:"dbl-readings"},card("rangeBoard",values.reduce((a,b)=>a+b,0)),card("lastSample",latest),card("sampleDelta",change),card("samplePeak",Math.max(...values))),
            h(PassengerPlot,{key:period,text,values,step,clock:data.clock}),
            h("p",{className:"dbl-note"},text("boardingDescription"))) :
            h("p",{className:"dbl-note",role:"status"},text("boardingNoData")));
}

function LineDispatch({row,text,busy,epoch,paused,reviewFleet}){
    const fixed=row.manualPolicy||row.service?.hasFleetPolicy;
    const managed=row.owned&&row.effectiveMode>0&&!fixed;
    const label=(fixed||row.fleetMode===0)?"dispatchFixed":!row.owned?"manualLine":paused?"dispatchPaused":
        row.edited?"editedLine":row.locked||row.dispatchProtected?"lockedLine":managed?"dispatchAuto":"manual";
    const held=row.status==="capacityHold";
    const target=held?0:managed?(row.dynamicTarget||row.target):(row.service?.count||null);
    const gap=!held&&target>row.vehicles&&row.status==="inService"?target-row.vehicles:0;
    const external=row.service?.otherFleet||row.manualPolicy&&!row.service?.hasFleetPolicy;
    const reason=row.edited?"editedLine":row.locked||row.dispatchProtected?"lockedLine":external?"otherDispatch":null;
    return h("div",{className:"dbl-dispatch"},
        h("div",{className:"dbl-dispatch-main"},
            h("span",null,text(label)),
            h("strong",null,fill(text(target==null?"lineActualShort":"lineCountShort"),{n:target,v:row.vehicles}))),
        (held||gap>0)&&h("div",{className:"dbl-dispatch-next"},
            h("span",null,held?text("lineWaitingDepot"):fill(text("lineDispatchGap"),{n:gap})),
            held&&h(Action,{onClick:reviewFleet},text("reviewFleet"))),
        row.owned&&(fixed||row.fleetMode===0||(!paused&&!managed&&!reason))&&h("div",{className:"dbl-inline"},
            h(Action,{disabled:!!reason||busy||row.inTrial||row.serviceResult==="servicePending",
                onClick:()=>trigger(group,"editService",JSON.stringify({epoch,key:row.key,version:row.version,owned:true,action:"autoService",value:0}))},
                text("dispatchRestore")),h("span",null,reason?text(reason):row.inTrial?text("lineTrial"):busy?text("lineBusy"):null)),
        row.serviceResult==="servicePending"&&h("span",null,text("servicePending")));
}

function FleetMonitor({text,busy,trialPending,canLocate,drafts,initial,memory,reviewFleet}) {
    const [section,setSection]=useState(initial?.section||memory.section||"overview");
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
    const [issuesOnly,setIssuesOnly]=useState(memory.issuesOnly??false);
    const [byQueue,setByQueue]=useState(memory.byQueue??false);
    const [query,setQuery]=useState(memory.query??"");
    const [opened,setOpened]=useState(initial?.id||memory.opened||null);
    const scrollRemember=memory.scroll??(memory.scroll={});
    useEffect(()=>{Object.assign(memory,{section,issuesOnly,byQueue,query,opened});},
        [memory,section,issuesOnly,byQueue,query,opened]);
    const cityPaused=readState(useValue(automationBinding),{}).paused;
    const rows=readState(useValue(operationsBinding),[]);

    const key=row=>row.key+"/"+row.version;
    const filtered=rows.filter(row=>(!issuesOnly||priority(row))&&lineLabel(row,text).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    filtered.sort((a,b)=>(byQueue?b.waiting-a.waiting:priority(b)-priority(a))||a.number-b.number||a.key-b.key);
    const current=filtered.find(row=>key(row)===opened)??filtered[0];
    const currentKey=current?key(current):null;
    useEffect(()=>{ if(opened==null&&currentKey!=null)setOpened(currentKey); },[currentKey,opened]);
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
                h("input",{className:"dbl-search",type:"text",placeholder:text("findLineName"),"aria-label":text("findLineName"),
                    value:query,onInput:e=>setQuery(e.currentTarget.value),onChange:e=>setQuery(e.currentTarget.value)}),
                h("div",{className:"dbl-inline"},[["issuesOnly",issuesOnly,setIssuesOnly],["queueSort",byQueue,setByQueue]].map(([name,value,set])=>
                    h("button",{type:"button",key:name,className:"dbl-preset","aria-pressed":value,
                        onClick:()=>set(!value)},buttonLabel(text(name)))))),
            h(PlannerSidebar,{text,drawer:true,resetKey:JSON.stringify([query,byQueue,issuesOnly]),scrollRemember},
                filtered.map(row=>h("div",{key:key(row),className:"dbl-dispatch-row"},h("button",{className:"dbl-line-pick",type:"button",
                    "aria-pressed":row===current,onClick:()=>choose(row)},
                    h("div",{className:"dbl-between"},h("strong",null,lineLabel(row,text)),
                        h("span",{className:"dbl-health dbl-health-"+priority(row)},text(serviceIssue(row)))),
                    h("span",null,text("stationQueue")+" "+row.waiting+" "+text("personUnit"))),
                    h(LineDispatch,{text,row,epoch,paused:cityPaused,busy,reviewFleet}))))),
        h("div",{className:"dbl-fleet-detail"},
            current&&h("div",{className:"dbl-line-nav"},
                h("strong",null,lineLabel(current,text)+" · "+text(serviceIssue(current))),
                h(Action,{tone:"secondary",disabled:!!opening,onClick:()=>selectNative(current,true)},
                    opening?text("nativeWait"):fill(text("nativeOpen"),{n:current.number||"—"})),
                failed&&h("span",{role:"alert",className:"dbl-route-warning"},text("nativeFailed")),
                h("div",{className:"dbl-inline dbl-line-tabs"},shortcut("overview","overview"),current.service&&shortcut("service","serviceJump"),
                    current.owned!==false&&shortcut("trial","trialJump"),current.owned!==false&&shortcut("actions","lineActions"))),
            current?h(PlannerSidebar,{text,drawer:true,resetKey:key(current)+activeSection,scrollRemember},
                h(RouteControl,{key:key(current)+activeSection,row:current,text,busy,trialPending,canLocate,drafts,section:activeSection,setSection})):
                h("p",{className:"dbl-note"},text(query?"noMatches":"noIssues"))));
}

function SwapReview({state,text,local=false}) {
    const [choice,setChoice]=useState(null);
    const revision=state.swapRevision??0;
    const decision=choice&&choice.revision===revision&&choice.epoch===state.cityEpoch?choice.keep:null;
    function setDecision(keep){setChoice(keep===null?null:{keep,revision,epoch:state.cityEpoch});}
    const keepBlock=state.swapBroken>0||state.swapNew===0?"swapKeepBroken":state.swapPending>0?"swapKeepRouting":null;
    return h("section",{className:"dbl-swap",role:"status"},
        keepBlock&&h("p",{className:"dbl-route-warning"},text(keepBlock)),
        !local&&h("strong",null,text("swapTitle")),
        !local&&h("p",{className:"dbl-note"},fill(text("swapDetail"),state)),
        decision===null ? h("div",{className:"dbl-inline"},
            ...[true,false].map(keep=>h(Action,{key:String(keep),disabled:state.busy||(keep&&!!keepBlock),
                onClick:()=>setDecision(keep)},text(local?(keep?"keepTrial":"undoTrial"):(keep?"finishSwap":"undoSwap"))))) :
            h("div",null,h("p",{className:"dbl-route-warning"},text(local?(decision?"keepTrial":"undoTrial"):(decision?"finishSwap":"undoSwap"))+" · "+text("swapHint")),
                h("div",{className:"dbl-inline"},
                    h(Action,{onClick:()=>setDecision(null)},text("cancel")),
                    h(Action,{tone:"danger",disabled:state.busy||(decision&&!!keepBlock),onClick:()=>{
                        setDecision(null);trigger(group,"resolveSwap",JSON.stringify({epoch:state.cityEpoch??0,value:revision,action:decision?"keep":"undo"}));
                    }},text("confirmAction")))));
}

// Asset packs may have identical names, so names are for display only.
function gameImage(value){
    if(typeof value!=="string")return null;
    const src=value.trim();
    if(!/^(?:(?:coui|thumbnail|assetdb):\/\/|\/?Media\/)/i.test(src) ||
        /(?:^|\/)Placeholder\.svg(?:\?|$)/i.test(src))return null;
    return src;
}

function genericArtwork(src){
    return !src||/\/Media\/Game\/Icons\/(?:Bus|BusLine|BusStop|BusShelter|BusShelterBikeRacks|ElectricBuses)\.svg(?:[?#]|$)/i.test("/"+src);
}
function assetRows(items,vehicle,localization,text){
    const counts=new Map();
    const rows=items.map(({id,name:raw,thumbnail,icon,cover,width,subscribed,package:packageName})=>{
        const fallback=vehicle?raw:raw==="StopSign"?text("signFallback"):raw==="Shelter"?text("roofFallback"):raw;
        const name=localization.translate("Assets.NAME["+raw+"]",fallback)||fallback;
        counts.set(name,(counts.get(name)||0)+1);
        const images=[gameImage(thumbnail),gameImage(icon)].filter(Boolean);
        const packageImage=vehicle?gameImage(cover):null;
        const sources=[...new Set([...images.filter(src=>!genericArtwork(src)),packageImage,...images].filter(Boolean))];
        const shelter=!vehicle&&/shelter|canopy|pavilion|候车亭|候車亭/i.test(raw);
        const symbol="Media/Game/Icons/"+(vehicle?"Bus":shelter?"BusShelter":"BusStop")+".svg";
        if(!sources.includes(symbol))sources.push(symbol);
        return {id,raw,name,vehicle,sources,shelter,packageImage,subscribed,packageName,
            detail:width?fill(text("footprint"),{n:formatNumber(width)}):null};
    });
    for(const row of rows) if(counts.get(row.name)>1)
        row.name+=" · "+(row.packageName||((row.raw!==row.name?row.raw+" ":"")+"#"+row.id.split(":")[0]));
    return rows.sort((a,b)=>a.name.localeCompare(b.name));
}
function AssetPicture({item,text,compact}){
    const [index,setIndex]=useState(0);
    const src=item.sources[index];
    const generic=genericArtwork(src);
    return h("span",{className:"dbl-picture"+(compact?" dbl-picture-small":"")},
        src?h("img",{key:src,className:"dbl-model-img",src,alt:"",onError:()=>setIndex(index+1)}) :
        item.vehicle?h(TransitMark):h("span",{className:"dbl-fallback","aria-hidden":true},
            h("div",{className:"dbl-sign-pole"}),h("div",{className:"dbl-sign-face"}),
            item.shelter&&h("div",{className:"dbl-roof"}),item.shelter&&h("div",{className:"dbl-bench"}),h("div",{className:"dbl-curb"})),
        !compact&&(generic||src===item.packageImage)&&h("span",{className:"dbl-picture-caption"},text(generic?"assetSymbol":"pkgCover")));
}

function assetPicture(item,text,compact=false){
    return h(AssetPicture,{key:item.id+JSON.stringify(item.sources),item,text,compact});
}

function PickSummary({items,chosen,text}){
    const first=items.find(item=>chosen.includes(item.id));
    if(!first)return null;
    return h("span",{className:"dbl-pick-summary","aria-hidden":true},
        assetPicture(first,text,true),chosen.length>1&&h("span",null,"+"+(chosen.length-1)));
}

function AssetChoices({description,items,chosen,onChange,busy,text,empty,children,locate,actions,compatibility}){
    const [search,setSearch]=useState("");
    const [expanded,setExpanded]=useState(null);
    const [visible,setVisible]=useState(12);
    const [pickedOnly,setPickedOnly]=useState(false);
    const [subscribedOnly,setSubscribedOnly]=useState(false);
    useEffect(()=>{setExpanded(null);setVisible(12);},[search,pickedOnly,subscribedOnly]);
    const needle=search.trim().toLowerCase();
    const selected=new Set(chosen);
    const filtered=!!needle||pickedOnly||subscribedOnly;
    const shown=items.filter(item=>(!pickedOnly||selected.has(item.id))&&(!subscribedOnly||item.subscribed)&&
        [item.name,item.raw,item.packageName].some(value=>value?.toLowerCase().includes(needle)));
    const allShown=shown.length>0&&shown.every(item=>selected.has(item.id));
    function toggleShown(){
        const next=new Set(chosen);
        for(const item of shown) if(allShown)next.delete(item.id);else next.add(item.id);
        onChange([...next]);
    }
    return h("section",{className:"dbl-studio dbl-assets"},
        description&&h("p",{className:"dbl-note"},text(description)),actions,
        h("div",{className:"dbl-between dbl-count-head"},
            h("strong",null,fill(text("chosenCount"),{n:chosen.length,total:items.length})),
            h("button",{type:"button",className:"dbl-text-action",disabled:busy||!shown.length,
                onClick:toggleShown},
                buttonLabel(text(filtered ? (allShown?"clearResults":"selectResults") : (allShown?"selectNone":"selectEvery"))))),
        !locate&&items.length>0&&h("div",{className:"dbl-inline dbl-asset-filters"},
            h(Action,{"aria-pressed":pickedOnly,onClick:()=>setPickedOnly(!pickedOnly)},text("assetsOnlyPicked")),
            items.some(item=>item.subscribed)&&h(Action,{"aria-pressed":subscribedOnly,onClick:()=>setSubscribedOnly(!subscribedOnly)},
                text("assetsOnlySubscribed"))),
        items.length>6&&h("input",{type:"text",className:"dbl-search",placeholder:text("assetSearch"),"aria-label":text("assetSearch"),
            value:search,onChange:e=>setSearch(e.currentTarget.value),onInput:e=>setSearch(e.currentTarget.value)}),
        !shown.length&&h("p",{className:"dbl-note"},text(items.length?"noAssetMatch":empty)),
        (locate?shown:shown.slice(0,visible)).map(item=>{
            const checked=selected.has(item.id);
            const open=expanded===item.id;
            const depots=compatibility?.get(item.id);
            return h("div",{key:item.id,className:"dbl-resource"+(locate?"":" dbl-model-row")+(open?" dbl-enlarged":"")},
                !locate&&h("button",{type:"button",className:"dbl-view-model","aria-expanded":open,
                    "aria-label":open?text("close")+" · "+item.name:fill(text("assetZoom"),{name:item.name}),
                    onClick:()=>setExpanded(open?null:item.id)},
                    assetPicture(item,text),h("span",{className:"dbl-picture-zoom","aria-hidden":true},open?"−":"+")),
                h("button",{type:"button",className:"dbl-asset","aria-pressed":checked,"aria-label":item.label||item.name,
                disabled:busy,onClick:()=>onChange(checked?chosen.filter(id=>id!==item.id):[...chosen,item.id])},
                h("div",{className:"dbl-asset-name"},item.type&&h("span",null,item.type),h("strong",null,item.name),item.detail&&h("span",null,item.detail),
                    item.subscribed&&(!item.packageName||!item.name.includes(item.packageName))&&
                        h("span",null,item.packageName||text("assetSubscribed")),
                    depots?.length>0&&h("span",{className:"dbl-model-fits"},
                        fill(text("assetFitsDepot"),{depots:depots.join(" · ")}))),
                h("span",{className:"dbl-select-mark"},text(checked?"selectedMark":"chooseMark"))),
                locate&&h(Action,{disabled:busy,onClick:()=>locate(item.id),"aria-label":text("siteLocate")+" · "+item.name},text("siteLocate")));
        }),
        !locate&&shown.length>visible&&h(Action,{onClick:()=>setVisible(visible+12)},text("assetMore")+" · "+(shown.length-visible)),
        children);
}

function ExtraService({text,ready,canStart,startBlock,plan,metrics,reviewed,choices,selected,pick,assets,naming,warning,recommendation,
    scope,reviewKey,apply,rebuild,view,clearCandidates,unnamed,retryCoverage,estimateFailed}){
    const [approval,setApproval]=useState(null);
    const [all,setAll]=useState(false);
    const [limit,setLimit]=useState(String(ready?view.scenario.limit:5));
    const [custom,setCustom]=useState(ready&&![5,10,20,30].includes(view.scenario.limit));
    const [focus,setFocus]=useState(null);
    const mapDraft=useRef({});
    useEffect(()=>{
        if(!recommendation||!ready||reviewed||!selected.size)return;
        const timer=setTimeout(retryCoverage,160);
        return ()=>clearTimeout(timer);
    },[recommendation,ready,reviewed,reviewKey]);
    const value=limit.normalize("NFKC").trim();
    const number=/^[1-9][0-9]*$/.test(value)?Number(value):NaN;
    const valid=Number.isInteger(number)&&number<=2147483647;
    const changed=ready&&!recommendation&&number!==view.scenario.limit;
    const noGain=metrics.recorded>0 ? !(metrics.gained>0) : !(metrics.combinedWeighted>metrics.baselineWeighted);
    const duplicates=reviewed?(metrics.contributions??[]).filter(r=>r.duplicate&&selected.has(r.id)).map(r=>r.id):[];
    const block=!valid&&!recommendation?"invalidLimit":changed?"appendCountChanged":warning||(!selected.size?"zeroPicks":
        estimateFailed?"selectionEstimateFailed":!reviewed?"measuring":
        metrics.baselineSkipped?"partialPlan":metrics.duplicated?"duplicate":noGain?"noGain":null);
    function changeLimit(next){
        setApproval(null);
        setLimit(next);
    }
    return h("section",{className:"dbl-extra"},
        h("div",{className:"dbl-between dbl-adjust-title"},h("h3",null,text("appendMode")),
            h(Action,{disabled:!canStart||!valid,onClick:()=>{setApproval(null);setFocus(null);plan(number);}},text("planUnserved"))),
        h("div",{className:"dbl-append-limit"},h("strong",null,text("appendLimit")),
            h("div",{className:"dbl-inline"},[5,10,20,30].map(n=>
                h(Action,{key:n,"aria-pressed":!custom&&number===n,onClick:()=>{setCustom(false);changeLimit(String(n));}},n)),
                h(Action,{"aria-pressed":custom,onClick:()=>setCustom(true)},text("custom")),
                custom&&h("input",{className:"dbl-search dbl-append-input","aria-label":text("appendLimit"),inputMode:"numeric",
                    value:limit,onInput:e=>changeLimit(e.currentTarget.value),onChange:e=>changeLimit(e.currentTarget.value)}))),
        !valid&&h("p",{className:"dbl-route-warning"},text("invalidLimit")),
        (number>10||ready&&selected.size>10)&&h("div",{className:"dbl-append-warning"},
            h("p",null,text("appendMany")),h(Action,{disabled:!canStart||!valid,onClick:()=>rebuild(number)},text("rebuildCity"))),
        !canStart&&h("p",{className:"dbl-note"},text(startBlock)),
        ready&&h("div",{className:"dbl-extra-body"},
            recommendation&&h("strong",{role:"status"},fill(text("gapRecommendations"),{n:choices.length})),
            choices.length>0&&naming,
            h("div",{className:"dbl-extension-layout"},
            h("div",{className:"dbl-append-map"},h(MapView,{...view,draft:mapDraft,focus,stopFocus:-1,
                text,onPick:id=>setFocus(id),drawer:"extension"})),
            h("div",{className:"dbl-extension-options"},
            !choices.length&&h("p",{className:"dbl-note"},text("appendEmpty")),
            h("div",{className:"dbl-inline dbl-infill-choices"},(all?choices:choices.slice(0,12)).map(id=>{
                const effect=reviewed&&metrics.contributions?.find(r=>r.id===id);
                const name=view.routeById.get(id)?.proposedName||text(view.scenario.roadNaming===true?"roadNameUnavailable":"plannedNumber");
                return h(Action,{key:id,"aria-pressed":selected.has(id),onClick:()=>{setFocus(id);pick(id);}},
                    h("span",{className:"dbl-infill-name"},h("strong",null,name),
                        h("small",null,fill(text("candidateNumber"),{n:id+1})+(effect?.duplicate?" · "+text("duplicate"):
                            effect&&metrics.recorded>0?" · +"+text.number(effect.unique):""))));
            })),
            choices.length>12&&h(Action,{"aria-expanded":all,onClick:()=>setAll(!all)},text(all?"close":"morePicks")+" · "+choices.length))),
            reviewed&&h(BaselineComparison,{scenario:metrics,text,observed:metrics.recorded>0}),
            block&&h("p",{className:"dbl-route-warning",role:"status"},text(block)),
            block==="roadNamesNeedAction"&&h(Action,{onClick:()=>clearCandidates(unnamed)},
                fill(text("chooseNamedCandidates"),{n:unnamed.length})),
            block==="duplicate"&&duplicates.length>0&&h(Action,{onClick:()=>clearCandidates(duplicates)},
                fill(text("chooseNonDuplicate"),{n:duplicates.length})),
            block==="selectionEstimateFailed"&&h(Action,{onClick:retryCoverage},text("recalculateCoverage")),
            assets,
            !block&&approval===scope?h("div",{className:"dbl-inline"},
                h(Action,{onClick:()=>setApproval(null)},text("cancel")),
                h(Action,{tone:"primary",onClick:()=>{setApproval(null);apply();}},text("confirmAction"))):
                h(Action,{tone:"primary",disabled:!!block,onClick:()=>setApproval(scope)},text("appendMode")+" · "+selected.size)));
}

function CityRebuildResult({result,text}){
    return result&&h("section",{className:"dbl-notice dbl-build-result",role:"status"},
        h("strong",null,text(result.reason)),h("p",null,fill(text("rebuildCounts"),result)),
        result.unconfirmedStops>0&&h("p",null,fill(text("rebuildUnconfirmedStops"),{n:result.unconfirmedStops})),
        result.alreadyAbsent>0&&h("p",null,fill(text("rebuildAlreadyAbsent"),{n:result.alreadyAbsent})));
}

function DirectBuildReport({ result, text, locate }) {
    if (!result) return null;
    function failureText(failure) {
        const location=fill(text(failure.stop?"directBuildStop":"directBuildLine"),failure);
        return location+" · "+text(failure.reason);
    }
    const [first,...remaining]=result.failures??[];
    function failureRow(failure){
        return h("div",{className:"dbl-build-failure"},
            h("span",null,failureText(failure)),
            Number.isInteger(failure.location)&&h(Action,{onClick:()=>locate(failure.location)},text("findFailedStop")));
    }
    return h("section",{className:"dbl-notice dbl-build-result",role:"status"},
        h("strong",null,fill(text("directBuildOutcome"),result)),
        result.retainedOldNetwork&&h("p",null,text(result.built?"directBuildKept":"directBuildNothingReplaced")),
        first&&failureRow(first),
        remaining.length>0&&h(Fold,{label:text("directBuildMore")},
            h("ul",{className:"dbl-build-failures"},remaining.map(failure=>
                h("li",{key:failure.route+"/"+failure.stop},failureRow(failure))))));
}

function PlannerPanel({ onClose, text, lang, draft }) {
    const state = readState(useValue(stateBinding), EMPTY_PREVIEW);
    const trialActive=!!readState(useValue(automationBinding),{}).evolution?.kind;
    const mapJson = useValue(previewMapBinding);
    const scenarioJson = useValue(previewScenarioBinding);
    const computedJson = useValue(selectionBinding);
    const computed = useMemo(() => readState(computedJson, EMPTY_PREVIEW), [computedJson]);
    const vehicleModelsJson = useValue(vehicleModelsBinding);
    const buses = useMemo(()=>readState(vehicleModelsJson,[]),[vehicleModelsJson]);
    const stopModelsJson = useValue(stopModelsBinding);
    const catalogue=useMemo(()=>readState(stopModelsJson,[]),[stopModelsJson]);
    const stopModels=useMemo(()=>catalogue.map(x=>x.id),[catalogue]);
    const busModels=useMemo(()=>buses.map(x=>x.id),[buses]);
    const drafts=useMemo(()=>draft.current.services||(draft.current.services=new Map()),[draft]);
    const [reportLine,setReportLine]=useState(null);
    const memory=draft.current.tools||(draft.current.tools={lines:{},report:{},automation:{},scroll:{}});
    const hubChoices = readState(useValue(hubChoicesBinding), []);
    const localization = useLocalization();
    const map = useMemo(() => readState(mapJson, EMPTY_PREVIEW), [mapJson]);
    const scenario = useMemo(() => readState(scenarioJson, EMPTY_PREVIEW), [scenarioJson]);
    const privateRecommendation=!!(state.backgroundRecommendation||scenario.backgroundRecommendation&&!scenario.direct);
    const mainMap=useMemo(()=>privateRecommendation?{...map,routes:[]}:map,[privateRecommendation,map]);
    const existingMapScenario=useMemo(()=>privateRecommendation?{
        selected:[],demand:map.existingDemand??[],extent:map.existingDemand,recorded:scenario.recorded
    }:null,[privateRecommendation,map,scenario.recorded]);
    const [naming,setNaming]=useState(draft.current.naming??null);
    const namingChoice=naming&&naming.token===scenario.token?naming.roadNames:null;
    const roadNaming=namingChoice??scenario.roadNaming;
    const routeById = useMemo(() => new Map((map.routes ?? []).map(route => [route.id,namingChoice==null?route:
        {...route,proposedName:roadNaming?(route.roadTitle||route.proposedName):null}])), [map,namingChoice,roadNaming]);
    const [tool,setTool]=useState(null);
    function openLine(row,from,section){
        setReportLine({id:row.key+"/"+row.version,from,section,memory:{}});
        setTool("diagnostics");
    }
    function reviewFleet(){
        memory.automation.tab=2;
        setReportLine(null);
        setTool("maintenance");
    }
    function returnToSource(){
        setTool(reportLine.from);
        setReportLine(null);
    }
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
    const lastFocus=draft.current.focus?.token===scenario.token?draft.current.focus:null;
    const [compare,setCompare]=useState(lastFocus?.compare??false);
    const [focusId, setFocus] = useState(draft.current.edit?.id ?? lastFocus?.focusId ?? null);
    const [query, setQuery]=useState("");
    const [stopFocus, setStopFocus] = useState(lastFocus?.stopFocus??-1);
    useEffect(()=>{draft.current.focus={token:scenario.token,focusId,stopFocus,compare};},[draft,scenario.token,focusId,stopFocus,compare]);
    const [selection, setSelection] = useState(draft.current.selection ?? null);
    const [busDraft,setBusSelection] = useState(draft.current.buses ?? null);
    const [modelSelection, setModelSelection] = useState(draft.current.models ?? null);
    const [hubEdits, setSelectedHubs] = useState(draft.current.hubs ?? null);
    const [replace, setReplace] = useState(false);
    const [rebuildOpen,setRebuildOpen]=useState(false);
    const [discardKey,setDiscardKey] = useState(null);
    const [confirm, setConfirm] = useState(null);
    useEffect(() => {
        draft.current.selection = selection;
        draft.current.models = modelSelection;
        draft.current.buses = busDraft;
        draft.current.hubs = hubEdits;
        draft.current.edits = edits;
        draft.current.edit = edit;
    }, [selection, modelSelection, busDraft, hubEdits, edits, edit]);
    const close = useRef(null);
    const parsed = input.trim() === "" ? NaN : Number(input);
    const validCount = Number.isInteger(parsed) && parsed >= 0 && parsed <= 2147483647;
    const limit = validCount ? parsed : null;
    const ready = typeof state.status === "string" && !state.busy&&!saving;
    const previewReady = ready && !state.pendingSwap && ["PreviewReady","VehicleSelectionIncompatible"].includes(state.status) && !!scenario.token;
    const mainPreviewReady=previewReady&&!privateRecommendation;
    const currentSelection = !scenario.direct && selection && selection.token === scenario.token ? selection : null;
    const mode = currentSelection?.mode ?? "recommended";
    const recommended = scenario.selected ?? [];
    const previewHubs = scenario.hubs ?? [];
    const selectedHubs = hubEdits ?? previewHubs;
    const routes = map.routes ?? [];
    const extraHubs = scenario.direct ? [] : routes
        .filter(route => route.hub && !recommended.includes(route.id)).map(route => route.id);
    const comparing=compare&&mainPreviewReady;
    const routeIds = state.extensionDraft ? recommended : scenario.hubOnly ? routes.filter(route=>route.hub).map(route=>route.id) : comparing || mode === "all" || mode === "browse" ? routes.map(route => route.id) :
        [...extraHubs, ...recommended];
    const selectedIds = currentSelection?.ids ?? recommended;
    const hubOnly = scenario.hubOnly === true && !scenario.direct;
    const hubSelectionChanged = hubOnly && (selectedHubs.length !== previewHubs.length ||
        selectedHubs.some(id => !previewHubs.includes(id)));
    const selected = new Set(selectedIds);
    // null follows the catalogue until edited. An empty selection must stay empty.
    function usableIds(ids,choice){
        if(choice==null)return ids;
        const picked=new Set(choice);
        return ids.filter(id=>picked.has(id));
    }
    const selectedModels=useMemo(()=>usableIds(stopModels,modelSelection),[stopModels,modelSelection]);
    const busSelection=useMemo(()=>usableIds(busModels,busDraft),[busModels,busDraft]);
    const stopRows=useMemo(()=>assetRows(catalogue,false,localization,text),[catalogue,localization,text]);
    const busRows=useMemo(()=>assetRows(buses,true,localization,text),[buses,localization,text]);
    const vehicleConflicts=(state.vehicleConflicts??[])
        .filter(conflict=>!conflict.models.some(id=>busSelection.includes(id)))
        .map(conflict=>({...conflict, suggestions:busRows.filter(row=>conflict.models.includes(row.id)).slice(0,3)}));
    const matchingDepots=new Map();
    for(const conflict of vehicleConflicts)
        for(const id of conflict.models)
            matchingDepots.set(id,[...new Set([...(matchingDepots.get(id)??[]),...conflict.depots])]);
    useEffect(()=>{
        if(state.status==="VehicleSelectionIncompatible"&&!state.extensionDraft)setTool("vehicleModels");
    },[state.status,state.extensionDraft]);
    useEffect(()=>{
        if(previewReady)trigger(group,"refreshAssets");
    },[previewReady,scenario.token]);
    useEffect(()=>{
        if(tool==="stopModels"||tool==="vehicleModels")trigger(group,"refreshAssets");
    },[tool]);
    const focus = !privateRecommendation&&routeIds.includes(focusId) ? focusId : null;
    const existing = state.lines ?? 0;
    const removable = state.removableLines ?? existing;
    const replacing = !state.cityRebuildPreview && !state.extensionDraft && !hubOnly && replace && removable > 0;
    const comparisonReplace=!!state.cityRebuildPreview||replacing;
    const selectionKey = JSON.stringify({ token: scenario.token, routes: selectedIds, replace:comparisonReplace });
    const matched = computed.token === scenario.token && computed.replace===comparisonReplace && computed.selected?.length === selectedIds.length &&
        selectedIds.every((id, i) => id === computed.selected[i]);
    const unchanged = !currentSelection || (selectedIds.length === recommended.length &&
        selectedIds.every((id, i) => id === recommended[i]));
    const metrics = matched ? computed : unchanged ? scenario : EMPTY_PREVIEW;
    const demandUpdating=previewReady&&!hubOnly&&!matched&&!unchanged;
    const lastDemand=useRef(null);
    const currentDemand=matched||unchanged?metrics:null;
    useEffect(()=>{
        if(currentDemand && scenario.token && !hubOnly)
            lastDemand.current={token:scenario.token,city:state.cityEpoch,value:currentDemand};
        else if(!scenario.token || hubOnly)lastDemand.current=null;
    },[scenario.token,state.cityEpoch,currentDemand,hubOnly]);
    const cachedDemand=lastDemand.current;
    const mapDemand=currentDemand ?? (cachedDemand&&cachedDemand.token===scenario.token&&cachedDemand.city===state.cityEpoch
        ?cachedDemand.value:scenario);
    const mapScenario = useMemo(() => ({ ...metrics, selected:hubOnly&&!selectedIds.length?routes.filter(r=>r.hub).map(r=>r.id):selectedIds,
        demand:hubOnly?[]:mapDemand.demand??[], extent:hubOnly?[]:scenario.demand,
        recorded:hubOnly?0:mapDemand.recorded, demandUpdating }),
        [scenario, currentSelection, metrics, hubOnly, map, mapDemand, demandUpdating]);
    const summary = { old: replacing?removable:existing, count: selectedIds.length };
    const dirty=Object.keys(edits).length>0;
    const namingDirty=Object.prototype.hasOwnProperty.call(edits,"UseRoadNames");
    const unnamed=roadNaming===true?selectedIds.filter(id=>!routeById.get(id)?.proposedName):[];
    const missingRoadName=unnamed.length>0;
    const rebuildCompared=matched&&Number.isFinite(metrics.baselineLines);
    const editing=edit && edit.token===scenario.token ? edit : null;
    const manualDraft=ready && state.manualDraft && !state.pendingSwap && !scenario.direct;
    const discarding=manualDraft && discardKey===selectionKey;
    useEffect(()=>{ setDiscardKey(null); },[manualDraft,selectionKey]);
    const staleAssets=(busDraft!=null&&busDraft.length!==busSelection.length)||
        (modelSelection!=null&&modelSelection.length!==selectedModels.length);
    const assetWarning=!stopModels.length?"styleNone":!buses.length?"vehicleEmpty":staleAssets?"assetsChanged":
        !selectedModels.length?"noModel":!busSelection.length?"chooseBus":null;
    const invalidAssets=!!assetWarning;
    const disabled = discarding || !!editing || state.pendingSwap || !validCount || limit !== scenario.limit || hubSelectionChanged ||
        !selectedIds.length || invalidAssets || namingDirty || missingRoadName;
    const commitKey = JSON.stringify(edits)+"|"+selectionKey + "|" + existing + "|" + removable + "|" + JSON.stringify([selectedModels,busSelection,roadNaming]);
    function saveAndPlan(){
        if(!ready||state.pendingSwap||editing||!validCount)return;
        if(!dirty){redraw();return;}
        setSaving(true);setSaveError(false);setConfirm(null);
        trigger(group,"setOptions",JSON.stringify(Object.keys(edits).map(key=>({key,value:edits[key]}))));
    }
    function apply(replaceExisting,addition=false,rebuildToken=0) {
        if(invalidAssets||namingDirty||missingRoadName)return;
        if(!addition)setTool(null);
        setConfirm(null);
        setRebuildOpen(false);
        setReplace(false);
        trigger(group, "applyPreview", JSON.stringify({ epoch:state.cityEpoch??0, token: scenario.token, routes: selectedIds,
            stopModels: selectedModels, vehicleModels:busSelection, direct:true,
            replace:replaceExisting, existing, roadNaming, ...(addition?{addition:true}:{}), ...(rebuildToken?{rebuildToken}:{}) }));
    }
    const retryCoverage=()=>trigger(group,"measureSelection",selectionKey);
    const estimateFailed=!!state.selectionEstimateFailed&&!matched;
    useEffect(() => {
        if (!previewReady || privateRecommendation || matched) return;
        const timer = setTimeout(retryCoverage, 160);
        return () => clearTimeout(timer);
    }, [selectionKey, previewReady, matched, privateRecommendation]);
    useEffect(() => { setConfirm(null);setRebuildOpen(false); }, [commitKey, previewReady]);
    useEffect(() => { close.current?.focus?.(); }, []);
    useEffect(() => {
        if(!lastFocus){
            setCompare(false);
            if(!edit && !draft.current.expand){setFocus(null);setStopFocus(-1);}
        }
        setOptionsOpen(false);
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
        if (previewReady && !state.extensionDraft && count !== scenario.limit) {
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
        if(privateRecommendation||editing||!routeIds.includes(id)) return;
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

    function clearCandidates(excluded){
        const rejected=new Set(excluded);
        setSelection({token:scenario.token,mode:"browse",ids:selectedIds.filter(id=>!rejected.has(id))});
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
        if (rebuildOpen) setRebuildOpen(false);
        else if (confirm) setConfirm(null);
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
        ["maintenance","autoTab"],["report","report"]
    ];
    const secondary = [["hubChoices"],["cleanup"],...(state.coverageVerified?[["details"]]:[])];
    const activeTool = [...tools,...secondary,...(mainPreviewReady?[["stopModels"],["vehicleModels"]]:[])].some(item=>item[0]===tool) ? tool : null;
    const showMetrics = !!scenario.token && !privateRecommendation && (mainPreviewReady || (scenario.direct && !scenario.partial));
    const changeNeeded = previewReady && !state.extensionDraft && validCount && limit !== scenario.limit;
    const redraw = () => startRebuild(limit);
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
    const modelsHelp=vehicleConflicts.map((conflict,index)=>h("div",{className:"dbl-setting-card",key:index},
        h("p",{className:"dbl-route-warning"},fill(text("depotConflict"),{
            depots:conflict.depots.join(" · "),energy:conflict.energy.map(key=>copy["energy"+key]?text("energy"+key):key).join(" / ")
        })),
        h("div",{className:"dbl-inline"},conflict.suggestions.map(model=>
            h(Action,{key:model.id,disabled:!ready,onClick:()=>setBusSelection([...busSelection,model.id])},
                fill(text("depotAddModel"),{model:model.name})))),
        !conflict.suggestions.length&&h("p",{className:"dbl-note"},text("depotModelsMissing"))));
    const busChoices=h(AssetChoices,{text,description:"vehicleScope",empty:"vehicleEmpty",key:"bus",
        busy:!ready,chosen:busSelection,onChange:setBusSelection,items:busRows,compatibility:matchingDepots,actions:modelsHelp});
    const stopChoices=h(AssetChoices,{text,description:"styleScope",empty:"styleNone",key:"stop",
        busy:!ready,chosen:selectedModels,onChange:setModelSelection,items:stopRows});
    const extensionAssets=h("div",{className:"dbl-duo dbl-extension-assets"},
        h(Fold,{label:text("styleTool")+" · "+selectedModels.length+"/"+stopModels.length},stopChoices),
        h(Fold,{key:"bus-"+state.status,label:text("vehicleModels")+" · "+busSelection.length+"/"+busModels.length,
            defaultOpen:!!vehicleConflicts.length},busChoices));
    function startRebuild(count){
        setTool(null);setOptionsOpen(false);setReplace(false);setSelection(null);setSelectedHubs(null);
        setFocus(null);setStopFocus(-1);setRebuildOpen(false);
        draft.current.expand=null;
        trigger(group,"planCityRebuild",JSON.stringify({epoch:state.cityEpoch??0,limit:count}));
    }
    function reviewRebuild(){
        setRebuildOpen(true);
        trigger(group,"reviewCityRebuild",JSON.stringify({epoch:state.cityEpoch??0,token:scenario.token,routes:selectedIds,roadNaming}));
    }
    const rebuild=state.rebuildReview;
    const rebuildMatched=rebuildOpen&&rebuild?.preview===scenario.token&&rebuild.roadNaming===(roadNaming??false)&&rebuild.selected?.length===selectedIds.length&&
        selectedIds.every((id,i)=>rebuild.selected[i]===id);
    const namingPicker=h("div",{className:"dbl-preview-naming"},
        h("span",null,text("previewNaming")),
        h("div",{className:"dbl-segments",role:"group","aria-label":text("previewNaming")},
            [false,true].map(roadNames=>h("button",{key:String(roadNames),type:"button",className:"dbl-segment",
                disabled:!!editing||namingDirty,"aria-pressed":!!roadNaming===roadNames,onClick:()=>{
                    const choice={token:scenario.token,roadNames};
                    draft.current.naming=choice;
                    setNaming(choice);setRebuildOpen(false);setConfirm(null);
                }},buttonLabel(text(roadNames?"nameByRoad":"nameByNumber"))))));
    const additions=h(ExtraService,{text,ready:previewReady&&state.extensionDraft&&!editing,recommendation:privateRecommendation,
        canStart:ready&&!editing&&!state.pendingSwap&&!dirty&&(!manualDraft||state.extensionDraft),
        startBlock:state.busy?"lineBusy":state.pendingSwap?"trialWait":dirty?"notApplied":"draftBlock",
        clearCandidates,unnamed,retryCoverage,estimateFailed,reviewKey:selectionKey,
        plan:count=>{setReplace(false);setSelection(null);setSelectedHubs(null);
            trigger(group,"planExtension",JSON.stringify({epoch:state.cityEpoch??0,limit:count}));},
        metrics,reviewed:matched&&!replacing,choices:recommended,selected,pick:toggleRoute,assets:extensionAssets,naming:namingPicker,
        warning:namingDirty?"notApplied":missingRoadName?"roadNamesNeedAction":assetWarning,scope:commitKey,apply:()=>apply(false,true),rebuild:startRebuild,
        view:{map,scenario:{...mapScenario,limit:scenario.limit,roadNaming},routeById,cameraX:state.cameraRightX,cameraZ:state.cameraRightZ,
            plannerX:state.plannerRightX,plannerZ:state.plannerRightZ,busy:state.busy,noTrips:!state.collectedTrips}});
    const toolBody = activeTool==="hubChoices"?
        h(AssetChoices,{text,empty:"noHubs",
            items:hubChoices.map(hub=>({id:hub.id,type:text(hub.kind),name:hub.name||text(hub.kind),detail:"("+hub.x+", "+hub.z+")",
                label:text(hub.kind)+(hub.name?" · "+hub.name:"")+" ("+hub.x+", "+hub.z+")"})),
            chosen:selectedHubs,onChange:setSelectedHubs,busy:false,locate:id=>{trigger(group,"locateHub",id);onClose();},
            actions:h("div",{className:"dbl-hub-start"},h(Action,{tone:"primary",disabled:!canPlanHub,onClick:redrawHubs},text("hubPreviewAction")),
                h("p",{className:"dbl-note"},text(state.pendingSwap?"hubSwapWait":!ready?"hubWait":!selectedHubs.length?"hubSelectFirst":
                    scenario.token?"hubDraftNotice":"hubSeparate")))},
            (map.hubResults??[]).filter(result=>result.status!=="hubRouteReady").map(result=>
                h("p",{key:result.id,className:"dbl-note"},(result.name?result.name+" · ":"")+text(result.status)))) :
        activeTool === "moreSettings" ? h(Settings,{text,metrics,state,busy:state.busy||saving||!!editing,edits,setEdits}) :
        activeTool === "maintenance" ? h(Automation,{text,state,additions,busy:state.busy,memory:memory.automation,inspect:r=>openLine(r,"maintenance","overview")}) :
        activeTool === "diagnostics" ? h(FleetMonitor,{text,busy:state.busy,trialPending:state.pendingSwap,canLocate:onClose,drafts,initial:reportLine,memory:reportLine?.memory??memory.lines,reviewFleet}) :
        activeTool==="report"?h(OperationsReport,{text,memory:memory.report,inspect:r=>openLine(r,"report","overview")}):
        activeTool === "details" ? h(ResultDetails,{state,text}) :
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
        h("h3",null,text("routeLimit")),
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
        previewReady&&!state.cityRebuildPreview&&!state.extensionDraft&&namingPicker,
        previewReady && !state.extensionDraft && h("div",{className:"dbl-segments dbl-mode"},
            modeButton("recommended",text("restoreChoice"),text("recommendedOnly"),mode==="recommended" && unchanged,()=>chooseMode("recommended")),
            modeButton("all",text("pickAll"),text("unfilteredRoutes"),mode==="all" && selectedIds.length===routes.length,()=>chooseMode("all"))),
        mainPreviewReady && h("div",{className:"dbl-between dbl-aux"},
            state.canExpand && h("button",{type:"button",className:"dbl-text-action",disabled:hubSelectionChanged,
                "aria-label":text("moreRoutes"),onClick:()=>{draft.current.expand={token:scenario.token,ids:selectedIds};
                trigger(group,"moreRoutes",scenario.token);}},buttonLabel("+ "+text("searchMore"))),
            state.canExpand === false && h("span",{className:"dbl-muted"},text("noMore")),
            h("button",{type:"button",className:"dbl-text-action dbl-reset","aria-label":text("resetPicks"),
                onClick:()=>{setOptionsOpen(false);setSelection({token:scenario.token,mode:"browse",ids:[]});}},buttonLabel(text("clearPicks")))),
        null);
    const countChanged=validCount&&limit!==scenario.limit;
    const assetOpen=activeTool==="stopModels"||activeTool==="vehicleModels";
    const caution = !validCount ? "invalidLimit" : hubSelectionChanged ? "hubsChanged" :
        countChanged ? "resumePlanCount" : !selectedIds.length ? "zeroPicks" : missingRoadName?"roadNamesNeedAction":assetWarning;
    const assetTool=["vehicleEmpty","chooseBus"].includes(assetWarning)?"vehicleModels":"stopModels";
    const cautionAction=caution===assetWarning&&assetWarning
        ? h(Action,{onClick:()=>setTool(assetTool)},text("openAssetPicker"))
        : caution==="resumePlanCount"?h(Action,{onClick:()=>chooseCount(limit)},text("applyCount"))
        : caution==="roadNamesNeedAction"?h(Action,{onClick:()=>clearCandidates(unnamed)},fill(text("chooseNamedCandidates"),{n:unnamed.length})):null;
    const confirming = replacing && confirm === commitKey;
    const showPlan=mainPreviewReady&&!state.pendingSwap&&!editing;
    const expansion=optionsOpen&&!editing&&!comparing;
    const capacityShort=showPlan&&!caution&&matched&&metrics.availableSlots>=0&&
        metrics.availableSlots<(metrics.currentNight?metrics.night:metrics.day);
    const footer = h("div",{className:"dbl-commit"},
        previewReady&&manualDraft&&!expansion&&!editing&&!dirty&&manualPreview,
        showPlan && !state.cityRebuildPreview && !state.extensionDraft && !discarding && !confirming && removable>0 && h("div",{className:"dbl-segments dbl-method"},
            modeButton("append",text("planAppend"),text("appendMode"),!replacing,()=>{setReplace(false);setConfirm(null);}),
            modeButton("replace",text("replaceOld"),text("replaceMode"),replacing,()=>{setReplace(true);setConfirm(null);})),
        showPlan && replacing && state.protectedLines>0 && h("p",{className:"dbl-append-note"},
            fill(text("protectedCount"),{count:state.protectedLines})),
        capacityShort&&h("div",{className:"dbl-action-reason"},h("span",null,fill(text("capacityPreview"),{
                slots:metrics.availableSlots,n:Math.max(0,selectedIds.length-metrics.availableSlots)})),
                h(Action,{onClick:reviewFleet},text("reviewFleet"))),
        showPlan && caution && h("div",{className:"dbl-action-reason"},h("span",null,text(caution)),cautionAction),
        showPlan && confirming && h("p",{className:"dbl-route-warning"},
            fill(text("replaceHint"),summary)+" "+text("replacePartialNotice")),
        showPlan && !state.cityRebuildPreview && !state.extensionDraft && !discarding && existing>0 && !replacing && !caution && h("p",{className:"dbl-append-note"},fill(text("appendBrief"),summary)),
        saveError&&h("p",{className:"dbl-route-warning",role:"alert"},text("saveFailed")),
        dirty&&!editing&&!state.pendingSwap&&!state.busy&&!confirming&&h("div",{className:"dbl-pending"},
            h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool("moreSettings")},buttonLabel(text("notApplied"))),
            h(Action,{tone:"primary",disabled:saving||!validCount,onClick:saveAndPlan},text("rebuildCity"))),
        state.pendingSwap ? null :
        editing && !state.busy ? h("div",{className:"dbl-between"},
            h("span",{className:"dbl-route-warning"},fill(text("pendingEdit"),{id:editing.id+1})),
            h(Action,{onClick:()=>startEdit(null)},text("cancel"))) :
        state.busy ? (state.canCancel ? h(Action,{onClick:()=>trigger(group,"cancelPlan")},text("cancelPlan")) :
            h("p",{className:"dbl-note"},text("loading"))) :
        !mainPreviewReady || hubSelectionChanged ? dirty ? null : h(Action,{tone:"primary",disabled:discarding||!validCount||!ready,onClick:saveAndPlan},
            text("rebuildCity")) :
        state.cityRebuildPreview && !dirty ? h("section",{className:"dbl-rebuild-card"},
            h("strong",null,text("rebuildDraft")),
            namingPicker,
            rebuildCompared?h(BaselineComparison,{scenario:metrics,text,observed:metrics.recorded>0,showScope:true}):
                h("div",null,h("p",{className:"dbl-note",role:"status"},text(estimateFailed?"selectionEstimateFailed":"rebuildComparing")),
                    estimateFailed&&h(Action,{onClick:retryCoverage},text("recalculateCoverage"))),
            rebuildMatched?h("div",{className:"dbl-rebuild-review",role:"alert"},
                h("p",null,fill(text("rebuildScope"),{...rebuild,built:selectedIds.length})),
                h("p",{className:"dbl-note"},text("rebuildPolicy")),
                h("div",{className:"dbl-inline"},
                    h(Action,{onClick:()=>setRebuildOpen(false)},text("cancel")),
                    h(Action,{tone:"danger",disabled:disabled||!rebuildCompared,onClick:()=>apply(false,false,rebuild.token)},text("rebuildConfirm")))):
                h(Action,{disabled:disabled||!rebuildCompared,onClick:reviewRebuild},text("rebuildReview"))) :
        state.cityRebuildPreview ? null :
        state.extensionDraft ? h(Action,{onClick:()=>{memory.automation.tab=3;setTool("maintenance");}},text("appendMode")) :
        confirming ? h("div",{className:"dbl-confirm"},
            h(Action,{onClick:()=>setConfirm(null)},text("cancel")),
            h(Action,{tone:"danger",disabled,onClick:()=>apply(true)},fill(text("yesReplace"),summary))) :
        h(Action,{tone:dirty?"secondary":replacing?"danger":"primary",disabled,onClick:()=>replacing?setConfirm(commitKey):apply(false)},
            dirty?fill(text(replacing?"originalReplace":"originalPlan"),summary):replacing ? text("reviewReplace") : fill(text("applyDirect"),summary)));
    const hubFooter=h("div",{className:"dbl-commit"},
        missingRoadName&&namingPicker,
        invalidAssets&&h("p",{className:"dbl-route-warning"},text(assetWarning)),
        hubSelectionChanged&&h("p",{className:"dbl-note"},text("hubsChanged")),
        missingRoadName&&h("div",{className:"dbl-action-reason"},
            h("span",null,text("roadNamesNeedAction")),
            h(Action,{onClick:()=>clearCandidates(unnamed)},fill(text("chooseNamedCandidates"),{n:unnamed.length}))),
        h(Action,{tone:"primary",disabled:state.busy||state.pendingSwap||hubSelectionChanged||!selectedIds.length||
            invalidAssets||namingDirty||missingRoadName,onClick:()=>apply(false)},fill(text("hubBuildAction"),{n:selectedIds.length})));
    const lineList=h(PreviewRoutes,{scenario:{...scenario,roadNaming},ids:routeIds,selected,onToggle:previewReady?toggleRoute:null,
        metrics,editing,comparing,onEdit:startEdit,save:saveEdit,query,setQuery,pinned:previewReady,
        routeById,focus,onFocus:chooseRoute,stopFocus,onStopFocus:setStopFocus,text,
        notes:hubOnly?h("div",{className:"dbl-hub-notes"},
            !routeIds.length&&h("p",null,text("hubNoRoutes")),
            (map.hubResults??[]).filter(r=>r.status!=="hubRouteReady").map(r=>
                h("p",{key:r.id},(r.name?r.name+" · ":"")+text(r.status)))):null});
    const percent=metrics.recorded>0?100*metrics.covered/metrics.recorded:metrics.weighted;
    function planStat(label,value){
        return h("div",null,h("span",null,text(label)),h("strong",null,value));
    }
    const quickPlan=mainPreviewReady&&!hubOnly&&!editing&&h("div",{className:"dbl-quick-plan"},
        planStat("quickFleet",matched&&Number.isFinite(metrics.day)?fill(text("quickDuty"),metrics):"—"),
        !capacityShort&&matched&&metrics.availableSlots>=0&&planStat("quickSlots",text.number(metrics.availableSlots)));
    const contents = h("div", { className: "dbl-planner-overlay", onMouseDown: stopPropagation,
        onMouseUp: stopPropagation, onWheel: stopPropagation, onKeyDown: escape },
        h("section", { className: "dbl-planner-window", role: "dialog", "aria-modal": true, "aria-label": MOD_NAME },
            h("header", { className: "dbl-header dbl-window-header" },
                h(TransitMark), h("h2", null, MOD_NAME),
                h(Operations,{state,text,lang}),
                h("strong", { className: "dbl-active-line-count", "aria-live": "polite" },
                    mainPreviewReady && !state.lines ? fill(text("draftCount"),{count:selectedIds.length}) :
                        fill(text("activeLineCount"), { count: state.lines ?? 0 })),
                h("button", { ref: close, type: "button", className: "dbl-close", "aria-label": text("close"), onClick: onClose },
                    h("span", { className: "dbl-close-line dbl-close-line--forward", "aria-hidden": true }),
                    h("span", { className: "dbl-close-line dbl-close-line--back", "aria-hidden": true }))),
            h("div",{className:"dbl-tools"},
                tools.map(([id,short])=>{
                    const home=id==="networkHome";
                    const active=home?(!activeTool||["hubChoices","details"].includes(activeTool)):activeTool===id||(id==="diagnostics"&&activeTool==="cleanup");
                    return h("button",{type:"button",key:id,
                        className:"dbl-tool dbl-nav-"+id+(id==="cleanup"?" dbl-tool--danger":""),
                        onClick:()=>{setReportLine(null);setConfirm(null);setDiscardKey(null);if(home)setOptionsOpen(false);setTool(home||activeTool===id?null:id);},
                        "aria-label":text(short),"aria-expanded":active},buttonLabel(text(short)+(id==="moreSettings"&&dirty?" *":"")));
                })),
            (state.notice||state.noticeKey)&&h("div",{className:"dbl-notice",role:"status"},state.noticeKey?text(state.noticeKey):state.notice),
            activeTool!=="maintenance"&&(activeTool!=="diagnostics"||!trialActive)&&h(PendingDecision,{text,state,scope:activeTool??"plan"}),
            !state.busy&&h(CityRebuildResult,{result:state.rebuildResult,text}),
            !state.busy&&h(DirectBuildReport,{result:state.directBuildResult,text,locate:index=>{trigger(group,"locateBuildFailure",index);onClose();}}),
            state.busy && h("div",{className:"dbl-progress",role:"progressbar","aria-valuenow":Math.round((state.progress??0)*100)},
                h("div",{className:"dbl-progress-fill",style:{width:Math.round((state.progress??0)*100)+"%"}})),
            h("div", { className: "dbl-workspace"+(["diagnostics","report","cleanup","maintenance","details","moreSettings","hubChoices"].includes(activeTool)?" dbl-work-ops":"")+(activeTool?" dbl-working":"") },
                h("div",{className:"dbl-map-column"},
                    h("div",{className:"dbl-map-stage"+(activeTool&&!assetOpen?" dbl-with-tool":"")},
                        h(MapView, { draft, map:mainMap, cameraX:state.cameraRightX, cameraZ:state.cameraRightZ, scenario:existingMapScenario??mapScenario,
                            plannerX:state.plannerRightX,plannerZ:state.plannerRightZ,routeById, focus, stopFocus, text, busy:state.busy,onPick:pickMapRoute,editing,noTrips:!state.collectedTrips,drawer:((assetOpen?null:activeTool)??"")+(comparing?"-compare":"") }),
                        activeTool && !assetOpen && h("section",{className:"dbl-drawer",key:activeTool},
                            h("div",{className:"dbl-drawer-head"},
                                h("h3",null,text(activeTool==="hubChoices"?"hubPrompt":activeTool)),
                                activeTool==="diagnostics"&&h(Action,{onClick:()=>setTool("cleanup")},text("cleanup")),
                                activeTool==="cleanup"&&h(Action,{onClick:()=>setTool("diagnostics")},text("serviceTab")),
                                activeTool==="diagnostics"&&reportLine?.from&&h(Action,{onClick:returnToSource},
                                    text(reportLine.from==="report"?"returnReport":"returnAutomation")),
                                h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool(null)},buttonLabel(text("backMap")))),
                            activeTool==="diagnostics" || activeTool==="moreSettings" ? toolBody : h(PlannerSidebar,{drawer:true,text,resetKey:activeTool,scrollRemember:memory.scroll},toolBody))),
                    null),
                h("div",{className:"dbl-side"+(comparing?" dbl-compare":"")},
                    mainPreviewReady&&!editing&&h("div",{className:"dbl-asset-shortcuts"},
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":activeTool==="stopModels",
                            onClick:()=>setTool("stopModels")},h("span",{className:"dbl-model-summary"},text("styleTool")+" · "+selectedModels.length+"/"+stopModels.length,h(PickSummary,{items:stopRows,chosen:selectedModels,text}))),
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":activeTool==="vehicleModels",
                            onClick:()=>setTool("vehicleModels")},h("span",{className:"dbl-model-summary"},text("vehicleModels")+" · "+busSelection.length+"/"+busModels.length,h(PickSummary,{items:busRows,chosen:busSelection,text})))),
                    hubOnly&&h("div",{className:"dbl-hub-summary"},
                        h("strong",null,text("hubPreviewHeading")),
                        h("div",{className:"dbl-inline"},
                            h(Action,{onClick:()=>setTool("hubChoices")},text("hubEditTerminals")),
                            h(Action,{disabled:!ready||state.pendingSwap,onClick:redraw},text("hubRegular")))),
                    !activeTool&&!editing&&!hubOnly&&h("div",{className:"dbl-inline dbl-plan-links"},
                        h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool("hubChoices")},buttonLabel(text("hubTool"))),
                        state.coverageVerified&&h("button",{type:"button",className:"dbl-text-action",onClick:()=>setTool("details")},buttonLabel(text("briefDetails")))),
                    !hubOnly&&mainPreviewReady&&!editing&&h("div",{className:"dbl-compare-head"},
                        h("div",{className:"dbl-plan-caption"},
                            !state.cityRebuildPreview&&h("strong",{title:text("walkEstimate")},(Number.isFinite(percent)?text.number(percent,1)+"%":"…")+"  "+text(metrics.recorded>0?"reachShort":"weightedRate")),
                            expansion&&h("span",null,fill(text("selectionCount"),{n:selectedIds.length,total:routeIds.length}))),
                        !comparing&&h("button",{type:"button",className:"dbl-preset","aria-expanded":expansion,
                            onClick:()=>setOptionsOpen(!expansion)},buttonLabel(text(expansion?"goList":"adjustRoutes"))),
                        h("button",{type:"button",className:"dbl-preset","aria-pressed":comparing,
                            onClick:()=>{setQuery("");chooseRoute(null);setCompare(!comparing);}},buttonLabel(text(comparing?"closeCompare":"compare")))),
                    quickPlan,
                    assetOpen?h(PlannerSidebar,{text,resetKey:activeTool},
                        h("div",{className:"dbl-between"},
                            h("h3",null,text(activeTool==="vehicleModels"?"vehicleModels":"styleTool")),
                            h(Action,{onClick:()=>setTool(null)},text("backMap"))),
                        activeTool==="vehicleModels"?busChoices:stopChoices):
                    (hubOnly||mainPreviewReady&&!expansion)?lineList:h(PlannerSidebar, { text, resetKey:String(scenario.token)+comparing+expansion },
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
                            showHeader:!previewReady,hideComparison:!!state.cityRebuildPreview}) : info,
                        controls,
                        !previewReady&&!privateRecommendation&&lineList),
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
    const text = key => copy[key]?.[lang] ?? copyFallback[key]?.[lang] ?? copyFallback[key]?.[2] ?? key;
    text.number=(value,digits)=>displayNumber(value,lang,digits);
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
