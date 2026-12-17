// Browser bundle for the night render: the drawing and music of the campaign video, without React.
import {
  drawFrame,
  loadAssets,
  musicWav,
  variantInput,
} from "../../src/components/pms/campaign-video";

(window as unknown as Record<string, unknown>).__campaignVideo = {
  drawFrame,
  loadAssets,
  musicWav,
  variantInput,
};
