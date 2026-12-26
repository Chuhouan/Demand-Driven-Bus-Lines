using System;
using System.Collections.Generic;

namespace DemandBusLines.Localization
{
    internal static class ModLocaleMessages
    {
        // Traditional Chinese, German, Russian, Korean, Japanese, Brazilian Portuguese.
        private static readonly Dictionary<string, string[]> Messages = new Dictionary<string, string[]>
        {
            ["Select lines that add coverage without duplicating service."] = new[]
            {
                "路線重複或未增加涵蓋範圍，請重新選擇。",
                "Wählen Sie Linien, die die Abdeckung verbessern, ohne bestehende Linien zu duplizieren.",
                "Выберите линии, которые увеличивают охват без дублирования маршрутов.",
                "기존 노선과 중복되지 않고 수요 충족률을 높이는 노선을 선택하세요.",
                "重複を避け、カバー範囲が広がる路線を選んでください。",
                "Selecione linhas que ampliem a cobertura sem duplicar o serviço.",
            },
            ["Cleanup scope changed. Nothing removed. Review again."] = new[]
            {
                "清理範圍已經變化，未刪除任何內容。請重新確認。",
                "Der Löschumfang hat sich geändert. Es wurde nichts gelöscht. Prüfen Sie die Auswahl erneut.",
                "Список объектов изменился. Ничего не удалено. Проверьте выбор ещё раз.",
                "정리 범위가 변경되었습니다. 삭제한 항목은 없습니다. 다시 확인하세요.",
                "削除対象が変わりました。何も削除されていません。選択内容をもう一度確認してください。",
                "O escopo da limpeza mudou. Nada foi excluído. Revise novamente.",
            },
            ["Maintenance paused after an error. Check the mod log."] = new[]
            {
                "自動維護發生錯誤，已暫停。請查看模組記錄。",
                "Die automatische Wartung wurde nach einem Fehler pausiert. Prüfen Sie das Mod-Protokoll.",
                "Автоматическое обслуживание приостановлено из-за ошибки. Проверьте журнал мода.",
                "오류가 발생하여 자동 유지보수를 일시 정지했습니다. 모드 로그를 확인하세요.",
                "エラーが発生したため、自動メンテナンスを一時停止しました。MOD のログを確認してください。",
                "A manutenção foi pausada após um erro. Consulte o log do mod.",
            },
            ["One line added automatically. Check the operations panel."] = new[]
            {
                "已自動追加一條公車線，可在運營頁檢視。",
                "Eine Buslinie wurde automatisch hinzugefügt. Prüfen Sie sie unter „Betrieb“.",
                "Автоматически добавлена одна линия. Проверьте её в панели управления движением.",
                "버스 노선 하나를 자동으로 추가했습니다. 운영 화면에서 확인하세요.",
                "バス路線を 1 本自動で追加しました。「運行管理」で確認できます。",
                "Uma linha foi adicionada automaticamente. Confira no painel de operações.",
            },
            ["Keep at least three distinct stops. A shuttle needs two distinct stops, with the fixed hub first."] = new[]
            {
                "停靠順序無效。一般路線至少保留三個不同站點，轉運專線至少保留兩個不同站點，並以固定轉運站為首站。",
                "Mindestens drei verschiedene Haltestellen beibehalten. Bei Zubringern zu Verkehrsknoten reichen zwei verschiedene Haltestellen, sofern der feste Verkehrsknoten der erste Halt bleibt.",
                "Недопустимый порядок остановок. Обычная линия должна иметь не менее трёх разных остановок. Для линии к транспортному узлу нужны не менее двух разных остановок, причём заданный узел должен быть первым.",
                "정차 순서가 잘못되었습니다. 일반 노선은 서로 다른 정류장을 세 곳 이상 유지하세요. 거점 연결 노선은 서로 다른 정류장을 두 곳 이상 유지하고 지정한 거점을 첫 정류장에 배치해야 합니다.",
                "停車順が無効です。一般路線では異なるバス停を3か所以上残してください。連絡路線では固定の交通拠点を最初に置き、異なるバス停を合計2か所以上残してください。",
                "Mantenha pelo menos três pontos distintos. Nas linhas de ligação, mantenha o terminal fixo como primeira parada e pelo menos dois pontos distintos no total.",
            },
            ["Original stop order restored."] = new[]
            {
                "已恢復原始站序。",
                "Die ursprüngliche Haltestellenfolge wurde wiederhergestellt.",
                "Исходный порядок остановок восстановлен.",
                "기존 정차 순서를 복원했습니다.",
                "元の停車順に戻しました。",
                "A sequência original de paradas foi restaurada.",
            },
            ["Stop order updated. Recalculating coverage."] = new[]
            {
                "已更新站序，正在重新計算涵蓋。",
                "Die Haltestellenfolge wurde aktualisiert. Die Abdeckung wird neu berechnet.",
                "Порядок остановок изменён. Пересчитываем охват поездок.",
                "정차 순서를 수정했습니다. 수요 충족률을 다시 계산 중입니다.",
                "停車順を更新しました。カバー率を再計算しています。",
                "A ordem das paradas foi atualizada. Recalculando a cobertura.",
            },
            ["Routes, calls or protections changed. Existing service kept. Calculate a new preview."] = new[]
            {
                "預覽後路線、站序或保護狀態有變。舊網保留，請重新計算。",
                "Linien, Haltestellenfolge oder Schutzstatus haben sich geändert. Die bestehenden Linien bleiben erhalten. Berechnen Sie die Vorschau erneut.",
                "Изменились линии, порядок остановок или защита. Существующая сеть сохранена. Выполните расчёт заново.",
                "노선, 정차 순서 또는 보호 상태가 변경되었습니다. 기존 노선을 유지합니다. 미리보기를 다시 계산하세요.",
                "路線、停車順、または保護状態が変わりました。既存路線は維持されています。プレビューを再計算してください。",
                "As linhas, as paradas ou a proteção mudaram. O serviço atual foi mantido. Calcule uma nova prévia.",
            },
            ["Line updating. Select it again."] = new[]
            {
                "路線正在更新，請重新選擇。",
                "Die Linie wird gerade aktualisiert. Wählen Sie sie erneut aus.",
                "Данные линии обновляются. Выберите её снова.",
                "노선이 갱신되고 있습니다. 다시 선택하세요.",
                "路線を更新中です。もう一度選択してください。",
                "Atualizando a linha, selecione novamente.",
            },
            ["Protected line. Unlock it or accept the edited name and stops first."] = new[]
            {
                "路線已保護，請先解除鎖定或確認名稱及站序。",
                "Die Linie ist geschützt. Heben Sie den Schutz auf oder bestätigen Sie den geänderten Namen und die Haltestellenfolge.",
                "Линия защищена. Снимите блокировку или подтвердите изменённое название и порядок остановок.",
                "보호 중인 노선입니다. 먼저 잠금을 해제하거나 변경한 이름과 정차 순서를 승인하세요.",
                "この路線は保護されています。保護を解除するか、変更後の路線名と停車順を先に承認してください。",
                "A linha está protegida. Desbloqueie-a ou aceite o nome e as paradas editados.",
            },
            ["Finish or undo the pending replacement first."] = new[]
            {
                "先完成替換或恢復舊網，再移交路線。",
                "Bestätigen Sie zuerst den laufenden Linienwechsel oder machen Sie ihn rückgängig.",
                "Сначала подтвердите или отмените незавершённую замену линий.",
                "먼저 노선 교체를 확정하거나 되돌리세요.",
                "進行中の路線の入れ替えを先に確定するか、元に戻してください。",
                "Confirme ou desfaça a substituição pendente primeiro.",
            },
            ["Clear the manual override or wait for the previous change."] = new[]
            {
                "請先解除手動配車或等待上次修改生效。",
                "Heben Sie die manuelle Fahrzeugvorgabe auf oder warten Sie, bis die vorherige Änderung wirksam ist.",
                "Снимите ручное ограничение на число автобусов или дождитесь применения предыдущего изменения.",
                "수동 설정을 해제하거나 이전 변경이 적용될 때까지 기다리세요.",
                "手動の台数指定を解除するか、前回の変更が反映されるまで待ってください。",
                "Remova o ajuste manual da frota ou aguarde a alteração anterior entrar em vigor.",
            },
            ["Not applied. Check protection and dispatch settings."] = new[]
            {
                "操作未生效。請檢查路線保護與配車設定。",
                "Änderung nicht übernommen. Prüfen Sie den Schutzstatus und die Fahrzeugzuteilung.",
                "Проверьте защиту линии и настройки назначения автобусов.",
                "적용되지 않았습니다. 노선 보호 상태와 배차 설정을 확인하세요.",
                "路線の保護と配車設定を確認してください。",
                "Alteração não aplicada. Confira a proteção da linha e os ajustes de frota.",
            },
            ["A stop is missing or the line is incomplete. Open Try changes and choose Find a replacement."] = new[]
            {
                "停靠站遺失或路線不完整。請在「試改路線」中選擇「尋找替代站」。",
                "Eine Haltestelle fehlt oder die Linie ist unvollständig. Wählen Sie unter „Änderungen testen“ die Option „Ersatzhaltestelle suchen“.",
                "Не хватает остановки или линия неполная. Откройте «Попробовать изменить линию» и выберите «Найти замену остановке».",
                "정류장이 누락되었거나 노선이 완성되지 않았습니다. 노선 변경 시험에서 대체 정류장 찾기를 선택하세요.",
                "停留所がないか、路線が未完成です。「路線の変更を試す」から「代わりの停留所を探す」を選んでください。",
                "Falta um ponto ou a linha está incompleta. Em “Testar mudanças”, escolha “Procurar ponto substituto”.",
            },
            ["Updated recommendations are ready for review."] = new[]
            {
                "近期出行建議已更新，等待你選擇。",
                "Aktualisierte Empfehlungen sind zur Überprüfung bereit.",
                "Обновленные рекомендации готовы к рассмотрению.",
                "갱신된 노선 제안을 확인할 수 있습니다.",
                "最新の路線案を確認できます。",
                "Recomendações atualizadas estão prontas para revisão.",
            },
            ["Planning from recent trips."] = new[]
            {
                "正在根據近期出行計算建議。",
                "Linienvorschläge werden anhand der zuletzt erfassten Fahrten berechnet.",
                "Готовим предложения по недавним поездкам.",
                "최근 통행 기록을 바탕으로 노선을 계산 중입니다.",
                "最近記録された移動をもとに路線案を計算しています。",
                "Planejando com base nas viagens recentes.",
            },
            ["Some existing service could not be assessed. Suggestions only."] = new[]
            {
                "現有路線有未能評估的站段，本輪僅提供建議。",
                "Ein Teil des bestehenden Angebots ließ sich nicht bewerten. Es werden nur Vorschläge angezeigt.",
                "Часть существующей сети не удалось оценить. В этот раз будут только предложения.",
                "일부 기존 노선을 평가할 수 없어 제안만 제공합니다.",
                "既存路線の一部を評価できませんでした。今回は候補の表示のみです。",
                "Parte do serviço atual não pôde ser avaliada. Somente sugestões estão disponíveis.",
            },
            ["Persistent gap detected twice. Adding one line."] = new[]
            {
                "連續兩次檢測到同一缺口，正在追加 1 條路線。",
                "Dieselbe Versorgungslücke wurde zweimal in Folge erkannt. Eine Linie wird hinzugefügt.",
                "Один и тот же пробел в охвате обнаружен два раза подряд. Добавляется одна линия.",
                "같은 수요 미충족 구간을 두 번 연속 확인하여 노선 하나를 추가 중입니다.",
                "同じ未対応の需要を 2 回続けて検出したため、路線を 1 本追加します。",
                "A mesma lacuna foi detectada duas vezes. Adicionando uma linha.",
            },
            ["New corridor suggested. Will recheck next cycle."] = new[]
            {
                "發現可補充的走廊，下一輪會再次核對。",
                "Eine mögliche neue Verbindung wurde gefunden und wird beim nächsten Durchlauf erneut geprüft.",
                "Предложено новое направление. Повторная проверка будет в следующем цикле.",
                "새로 연결할 구간이 있습니다. 다음 점검에 다시 확인합니다.",
                "新たに結べそうな区間が見つかりました。次の確認時に再評価します。",
                "Foi sugerido um novo corredor. A verificação será repetida no próximo ciclo.",
            },
            ["No additional coverage found this cycle."] = new[]
            {
                "本輪沒有找到可增加涵蓋的路線。",
                "In diesem Durchlauf wurde keine Linie mit zusätzlicher Abdeckung gefunden.",
                "В этот раз не найдено линий, которые увеличили бы охват поездок.",
                "이번 점검에서 수요 충족률을 높일 노선을 찾지 못했습니다.",
                "今回は、対応できる移動を増やす路線が見つかりませんでした。",
                "Nenhuma linha com cobertura adicional foi encontrada neste ciclo.",
            },
            ["Using game-wide preferences."] = new[]
            {
                "本城已恢復遊戲選項中的預設設定。",
                "Diese Stadt verwendet wieder die Einstellungen aus den Spieloptionen.",
                "Для этого города снова используются общие настройки мода.",
                "게임 옵션의 공통 설정을 사용합니다.",
                "この街では、ゲームのオプションで指定した共通設定を使います。",
                "Esta cidade voltou a usar as configurações gerais do mod nas opções do jogo.",
            },
            ["City preferences updated. Preview again to apply."] = new[]
            {
                "本城偏好已更新。重新預覽後生效。",
                "Stadteinstellungen gespeichert. Berechnen Sie eine neue Vorschau, um sie anzuwenden.",
                "Настройки города сохранены. Рассчитайте новый предварительный вариант, чтобы их применить.",
                "도시 설정을 저장했습니다. 다시 미리 보면 적용됩니다.",
                "街ごとの設定を保存しました。新しいプレビューを作成すると反映されます。",
                "As preferências da cidade foram atualizadas. Gere outra prévia para aplicá-las.",
            },
            ["Preview discarded. Existing service is unchanged."] = new[]
            {
                "已捨棄預覽，現有路線保持原狀。",
                "Vorschau verworfen. Die vorhandenen Linien bleiben bestehen.",
                "Предпросмотр отменён. Существующие линии сохранены.",
                "미리보기를 폐기했습니다. 기존 노선은 그대로 유지됩니다.",
                "プレビューを破棄しました。既存路線はそのままです。",
                "A prévia foi descartada. O serviço atual permanece igual.",
            },
            ["Line updating. Try again shortly."] = new[]
            {
                "路線正在更新，請稍後重試。",
                "Die Linie wird gerade aktualisiert. Versuchen Sie es gleich erneut.",
                "Данные линии обновляются. Попробуйте чуть позже.",
                "노선이 갱신되고 있습니다. 잠시 후 다시 시도하세요.",
                "路線を更新中です。少し待ってからやり直してください。",
                "A linha está sendo atualizada. Tente novamente em instantes.",
            },
            ["Decide whether to keep the trial lines or restore the original lines before changing service."] = new[]
            {
                "請先決定這條試營運路線的去留，再變更配車或票價。",
                "Entscheiden Sie zuerst, ob die Testlinien beibehalten oder die bisherigen Linien wiederhergestellt werden sollen. Ändern Sie erst dann Buszahl oder Fahrpreis.",
                "Завершите пробную эксплуатацию линии перед изменением её работы.",
                "배차나 운임을 변경하기 전에 시험 운행 노선을 유지할지, 기존 노선을 복원할지 결정하세요.",
                "車両数や運賃の設定を変更する前に、試験路線を採用するか元の路線を復元するか決めてください。",
                "Decida se mantém as linhas em teste ou restaura as anteriores antes de editar a operação.",
            },
            ["Remove protection before scheduling this line."] = new[]
            {
                "啟用晝夜排程前，請先解除路線保護。",
                "Heben Sie den Linienschutz auf, bevor Sie die Fahrzeugzahl für Tag und Nacht einstellen.",
                "Снимите защиту линии, прежде чем настраивать число автобусов днём и ночью.",
                "배차 계획을 설정하기 전에 노선 보호를 해제하세요.",
                "昼夜の配車を設定する前に、路線の保護を解除してください。",
                "Remova a proteção antes de programar a operação desta linha.",
            },
            ["Waiting for the previous change to take effect."] = new[]
            {
                "上次修改還在等待遊戲確認。",
                "Das Spiel hat die vorherige Änderung noch nicht übernommen.",
                "Ожидание, когда предыдущие изменения вступят в силу.",
                "이전 변경이 적용되기를 기다리고 있습니다.",
                "前回の変更がゲームに反映されるのを待っています。",
                "Aguardando o jogo confirmar a alteração anterior.",
            },
            ["Another vehicle policy is active. Clear it first."] = new[]
            {
                "其他配車策略正在管理本線。請先解除該設定。",
                "Für diese Linie gilt bereits eine andere Fahrzeugvorgabe. Deaktivieren Sie sie zuerst.",
                "На этой линии уже действует другой режим распределения автобусов. Сначала отключите его.",
                "다른 배차 정책이 적용 중입니다. 먼저 해제하세요.",
                "この路線には別の配車設定が適用されています。先に解除してください。",
                "Há outra política de frota ativa. Desative-a primeiro.",
            },
            ["Fare requested. Check the effective price."] = new[]
            {
                "已提交票價。請檢視遊戲實際扣費金額。",
                "Fahrpreisänderung angefordert. Prüfen Sie den tatsächlich berechneten Preis.",
                "Изменение тарифа отправлено. Проверьте фактическую стоимость проезда.",
                "운임 변경을 요청했습니다. 실제 적용 운임을 확인하세요.",
                "運賃の変更をゲームに送信しました。実際に適用された金額を確認してください。",
                "A tarifa foi solicitada. Confira o valor efetivamente cobrado.",
            },
            ["Vehicle settings are unavailable."] = new[]
            {
                "遊戲未提供有效的車輛設定。",
                "Fahrzeugeinstellungen sind nicht verfügbar.",
                "Настройки числа автобусов недоступны.",
                "차량 설정을 가져올 수 없습니다.",
                "ゲームから車両数の設定を取得できませんでした。",
                "As configurações do veículo não estão disponíveis.",
            },
            ["This target is unavailable. Refresh the range."] = new[]
            {
                "目前無法指定這個車輛數量，請查看最新的可設定範圍。",
                "Diese Fahrzeugzahl lässt sich derzeit nicht einstellen. Prüfen Sie den aktuellen Wertebereich.",
                "Такое число автобусов недоступно. Обновите диапазон.",
                "이 차량 수를 설정할 수 없습니다. 설정 가능한 범위를 다시 확인하세요.",
                "現在はこの台数を指定できません。設定できる台数の範囲を確認してください。",
                "Não é possível definir esse número de ônibus. Atualize a faixa disponível.",
            },
            ["Requested a fleet target. Availability and roads affect dispatch."] = new[]
            {
                "已向遊戲提交配車目標。實際派車取決於車庫和路況。",
                "Die Zielzahl wurde an das Spiel übermittelt. Die Zuteilung hängt von den verfügbaren Bussen und den Straßen ab.",
                "Целевое число автобусов отправлено. Фактический выпуск зависит от наличия автобусов и состояния дорог.",
                "목표 차량 수를 요청했습니다. 실제 배차는 차고지 여유와 도로 상황에 따라 달라집니다.",
                "目標台数をゲームに送信しました。実際の配車は車庫の空きと道路の状況によります。",
                "A meta foi enviada ao jogo. A quantidade efetiva depende dos ônibus disponíveis e das vias.",
            },
            ["Requested removal of the game fleet override."] = new[]
            {
                "已請求解除遊戲的固定配車設定。",
                "Aufhebung der im Spiel festgelegten Fahrzeugzahl angefordert.",
                "Отправлен запрос на сброс фиксированного числа автобусов, заданного в игре.",
                "게임에 지정된 고정 배차의 해제를 요청했습니다.",
                "ゲーム側の固定台数を解除するようリクエストしました。",
                "Foi solicitada a remoção da frota fixa definida no jogo.",
            },
            ["Day and night targets saved for the next service check."] = new[]
            {
                "已儲存晝夜配車目標。將在下次營運檢查時套用。",
                "Die Buszahl für Tag und Nacht wurde gespeichert und gilt ab der nächsten Betriebsprüfung.",
                "Целевое число автобусов на день и ночь сохранено. Настройки применятся при следующей проверке работы линии.",
                "주간·야간 배차 목표를 저장했습니다. 다음 운행 점검에 적용합니다.",
                "昼と夜の目標台数を保存しました。次回の運行確認から適用します。",
                "As metas diurna e noturna foram salvas. Serão usadas na próxima verificação da operação.",
            },
            ["Not applied. Check limits, route state and game policy."] = new[]
            {
                "設定未套用。請檢查可用範圍、路線狀態及遊戲配車設定。",
                "Nicht übernommen. Prüfen Sie den zulässigen Wertebereich, den Linienzustand und die Fahrzeugregel im Spiel.",
                "Настройка не применена. Проверьте допустимые значения, состояние линии и правила назначения автобусов в игре.",
                "적용하지 못했습니다. 설정 범위, 노선 상태, 게임의 배차 설정을 확인하세요.",
                "設定を適用できませんでした。入力範囲、路線の状態、ゲーム側の車両数設定を確認してください。",
                "A alteração não foi aplicada. Confira os limites, o estado da linha e a configuração de frota no jogo.",
            },
            ["No new lines remain. Restore the previous network."] = new[]
            {
                "新路線已不存在，請恢復原有路網。",
                "Es sind keine neuen Linien mehr vorhanden. Stellen Sie das bisherige Netz wieder her.",
                "Новых линий не осталось. Восстановите прежнюю сеть.",
                "새 노선이 남아 있지 않습니다. 기존 노선망을 복원하세요.",
                "新しい路線が残っていません。元の路線網を復元してください。",
                "Não restam linhas novas. Restaure a rede anterior.",
            },
            ["Finish the current task before changing this setting."] = new[]
            {
                "設定尚未修改。請先完成目前的作業。",
                "Beenden Sie die aktuelle Aufgabe, bevor Sie diese Einstellung ändern.",
                "Настройка не изменена. Сначала завершите текущую задачу.",
                "현재 작업을 마친 뒤 이 설정을 바꾸세요.",
                "この設定を変更する前に、現在の操作を完了してください。",
                "Configuração não alterada. Conclua a tarefa atual antes de alterá-la.",
            },
            ["Line unavailable. Select it again."] = new[]
            {
                "路線已變化，請重新選擇。",
                "Diese Buslinie ist derzeit nicht verfügbar. Wählen Sie sie erneut aus.",
                "Линия недоступна, выберите ее снова.",
                "노선을 사용할 수 없습니다. 다시 선택하세요.",
                "この路線は現在選べません。もう一度選択してください。",
                "Linha indisponível, selecione novamente.",
            },
            ["Existing line count changed. Preview again."] = new[]
            {
                "現有路線數量已變化，請重算。",
                "Die Anzahl bestehender Linien hat sich geändert. Berechnen Sie die Vorschau neu.",
                "Число действующих линий изменилось. Рассчитайте новый вариант.",
                "기존 노선 수가 달라졌습니다. 미리보기를 다시 계산하세요.",
                "既存の路線数が変わりました。プレビューを作り直してください。",
                "A quantidade de linhas existentes mudou. Gere outra prévia.",
            },
            ["Cannot route from stop {0} to {1}. The previous draft was kept."] = new[]
            {
                "第 {0} 站到第 {1} 站無法通行，已保留修改前的預覽。",
                "Keine Verbindung von Halt {0} zu Halt {1}. Die alte Vorschau bleibt erhalten.",
                "От остановки {0} до остановки {1} не удалось проложить путь. Прежний вариант сохранён.",
                "{0}번째 정류장에서 {1}번째 정류장까지 경로를 찾을 수 없습니다. 이전 미리보기를 유지합니다.",
                "停留所 {0} から {1} までの経路が見つかりません。前のプレビューを維持します。",
                "Não há trajeto da parada {0} à parada {1}. A prévia anterior foi mantida.",
            },
            ["Requested a path refresh for section {0} and nearby connections. Stops unchanged."] = new[]
            {
                "已請求重算第 {0} 段及相鄰連線，保留原站序。",
                "Die Streckenberechnung für Abschnitt {0} und angrenzende Verbindungen wurde angefordert. Die Haltestellenfolge bleibt gleich.",
                "Запрошен пересчёт пути на участке {0} и прилегающих участках. Порядок остановок сохранён.",
                "{0}번째 구간 및 인접 연결의 경로를 다시 계산하도록 요청했습니다. 기존 정차 순서는 유지됩니다.",
                "区間 {0} と隣接区間の経路の再計算をゲームに依頼しました。停車順は変わりません。",
                "Foi solicitado o recálculo dos trajetos do trecho {0} e das conexões próximas. A ordem original dos pontos foi mantida.",
            },
            ["Requested a refresh of passenger paths. Stops unchanged."] = new[]
            {
                "已請求重新整理乘客尋路連線，站序未變。",
                "Die Neuberechnung der Fahrgastwege wurde angefordert. Die Haltestellenfolge bleibt gleich.",
                "Запрошен пересчёт путей пассажиров. Остановки не изменены.",
                "승객 이동 경로를 다시 계산하도록 요청했습니다. 정차 순서는 그대로 유지됩니다.",
                "乗客の経路の再計算をゲームに依頼しました。停車順は変わりません。",
                "Foi solicitado o recálculo dos trajetos dos passageiros. A ordem dos pontos foi mantida.",
            },
            ["Routing still in progress."] = new[]
            {
                "遊戲仍在尋路，請稍後檢查。",
                "Das Spiel berechnet noch den Fahrweg. Versuchen Sie es später erneut.",
                "Игра ещё рассчитывает маршрут.",
                "운행 경로를 계산 중입니다.",
                "ゲームが走行経路を計算中です。少し待ってから確認してください。",
                "O jogo ainda está calculando o trajeto.",
            },
            ["Replacement confirmed. Kept {0} edited or protected lines."] = new[]
            {
                "已確認替換。另保留 {0} 條已編輯或受保護路線。",
                "Austausch bestätigt. {0} bearbeitete oder geschützte Linien bleiben bestehen.",
                "Замена подтверждена. Сохранено изменённых или защищённых линий: {0}.",
                "노선 교체를 확정했습니다. 편집되었거나 보호 중인 노선 {0}개를 유지했습니다.",
                "置き換えを確定しました。編集済みまたは保護中の路線 {0} 本を維持しました。",
                "Substituição confirmada. Foram mantidas {0} linhas editadas ou protegidas.",
            },
            ["Previous service restored. Kept {0} edited or protected lines."] = new[]
            {
                "已恢復舊線。另保留 {0} 條已編輯或受保護路線。",
                "Vorheriges Netz wiederhergestellt. {0} bearbeitete oder geschützte Linien bleiben bestehen.",
                "Прежняя сеть восстановлена. Сохранено изменённых или защищённых линий: {0}.",
                "기존 노선망을 복원했습니다. 편집되었거나 보호 중인 노선 {0}개를 유지했습니다.",
                "元の路線網を復元しました。編集済みまたは保護中の路線 {0} 本を維持しました。",
                "A rede anterior foi restaurada. Foram mantidas {0} linhas editadas ou protegidas.",
            },
        };

        internal static string Translate(string locale, string chinese, string english)
        {
            if (string.IsNullOrEmpty(locale)) return english;
            int dash = locale.IndexOf('-');
            string language = dash < 0 ? locale : locale.Substring(0, dash);
            if (language.Equals("zh", StringComparison.OrdinalIgnoreCase))
            {
                switch (locale.ToLowerInvariant())
                {
                    case "zh-hant":
                    case "zh-hant-tw":
                    case "zh-hant-hk":
                    case "zh-hant-mo":
                    case "zh-tw":
                    case "zh-hk":
                    case "zh-mo":
                        break;
                    default:
                        return chinese;
                }
            }

            int index;
            switch (language.ToLowerInvariant())
            {
                case "zh": index = 0; break;
                case "de": index = 1; break;
                case "ru": index = 2; break;
                case "ko": index = 3; break;
                case "ja": index = 4; break;
                case "pt": index = 5; break;
                default: return english;
            }
            return Messages.TryGetValue(english, out string[] translations) ? translations[index] : english;
        }
    }
}
