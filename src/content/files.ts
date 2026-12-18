import "server-only";
import { chineseDemo } from "@/lib/demo-language";
import { isDemo } from "@/lib/database-config";

// Inert text fixtures. Actual attachments are stored only in the database.
export const knowledgeFiles = !isDemo()
  ? []
  : chineseDemo()
    ? [
        [
          "海湾行程单.txt",
          "出发前取用 · 可临时交给行程助手",
          "虚构行程。中央车站北口集合，09:10 发车，15:00 办理入住。",
        ],
        [
          "证件副本示例.txt",
          "纯文字占位 · 不含真实证件信息",
          "这只是演示用的空白占位文件，不能作为身份证明。",
        ],
        [
          "设备接线清单.txt",
          "家庭影院 · 需要两根线",
          "用 HDMI 线连接笔记本与投影仪。再用 3.5 mm 音频线接到音箱。",
        ],
      ]
    : [
        [
          "harbor-bay-itinerary.txt",
          "For the trip · Share with a travel assistant",
          "Fictional trip. North entrance, Central Station. Train at 09:10. Check in at 15:00.",
        ],
        [
          "id-copy-sample.txt",
          "Text placeholder · No identity details",
          "Empty demo placeholder. This file is not proof of identity.",
        ],
        [
          "film-night-kit.txt",
          "Home cinema · Two cables",
          "HDMI from laptop to projector. 3.5 mm cable from projector to speaker.",
        ],
      ];
