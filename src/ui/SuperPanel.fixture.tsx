import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { SuperPanel } from "./SuperPanel";
import { plugins, statusMessage } from "../core/state";
import {
  refreshSuperPanelItems,
  superPanelContext,
  superPanelQuery,
  superPanelSelectedIndex,
} from "../core/super_panel";

plugins.set([
  {
    id: "translate",
    dir: "/tmp/mewtools-super-panel-translate",
    manifest: {
      title: "翻译",
      features: [
        {
          code: "translate",
          explain: "翻译选中文本",
          cmds: [{ type: "over", label: "翻译文本", minLength: 1 }],
        },
        {
          code: "json",
          explain: "格式化 JSON",
          cmds: [{ type: "regex", label: "JSON 格式化", match: "^\\s*[\\[{]" }],
        },
      ],
    },
  },
  {
    id: "calc",
    dir: "/tmp/mewtools-super-panel-calc",
    manifest: {
      title: "计算器",
      features: [{ code: "calc", explain: "打开计算器", cmds: ["计算器"] }],
    },
  },
]);

statusMessage.set("");
superPanelContext.set({
  text: '{"a":1}',
  files: [],
  image: null,
  windowInfo: null,
  source: "selection",
});
superPanelQuery.set("");
superPanelSelectedIndex.set(0);
refreshSuperPanelItems();

mount(() => (
  <Window
    id="super-panel"
    title="Mewtools 超级面板"
    defaultSize={{ width: 420, height: 400 }}
    frame="none"
    closeOnEscape
  >
    <SuperPanel />
  </Window>
));
