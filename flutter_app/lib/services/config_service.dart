import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

class ConfigService {
  static late SharedPreferences _prefs;
  static const _configKey = 'app_config';
  static const _firstLaunchKey = 'first_launch';

  // 初始化
  static Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
  }

  // 检查是否已配置
  static Future<bool> isConfigured() async {
    final config = await getConfig();
    return config['backendUrl'] != null &&
        config['backendUrl'].toString().isNotEmpty &&
        config['apiKey'] != null &&
        config['apiKey'].toString().isNotEmpty;
  }

  static Future<Map<String, dynamic>> getConfig() async {
    final configJson = _prefs.getString(_configKey);

    if (configJson != null) {
      return jsonDecode(configJson) as Map<String, dynamic>;
    }

    // 返回默认配置
    return {
      'studentName': '',
      'backendUrl': 'http://192.168.1.100:3000',
      'apiKey': '',
      'userId': null,
    };
  }

  static Future<void> saveConfig(Map<String, dynamic> config) async {
    final configJson = jsonEncode(config);
    await _prefs.setString(_configKey, configJson);
  }

  static Future<bool> get isFirstLaunch async {
    return _prefs.getBool(_firstLaunchKey) ?? true;
  }

  static Future<void> setFirstLaunchCompleted() async {
    await _prefs.setBool(_firstLaunchKey, false);
  }
}
