import { HUD } from './HUD.js';
import { MainMenu } from './MainMenu.js';
import { SettingsUI } from './SettingsUI.js';
import { Notifications } from './Notifications.js';

export class UIManager {
  constructor(bus, player, settings) {
    this.menu = new MainMenu(bus);
    this.hud = new HUD(bus, player);
    this.settingsUI = new SettingsUI(settings);
    this.notifications = new Notifications(bus);
  }
}
