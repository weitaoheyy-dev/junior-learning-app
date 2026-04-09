import 'dart:io';
import 'package:permission_handler/permission_handler.dart';

class PermissionService {
  static Future<bool> requestStoragePermission() async {
    // 检查是否是Android平台
    if (!await _isAndroid()) {
      return true;
    }

    // 安卓13+ 使用新的媒体权限
    if (await _isAndroid13OrAbove()) {
      final photos = await Permission.photos.request();
      final videos = await Permission.videos.request();
      final audio = await Permission.audio.request();

      return photos.isGranted || videos.isGranted || audio.isGranted;
    } else {
      // 安卓12及以下使用存储权限
      final status = await Permission.storage.request();
      return status.isGranted;
    }
  }

  static Future<bool> checkStoragePermission() async {
    if (!await _isAndroid()) {
      return true;
    }

    if (await _isAndroid13OrAbove()) {
      final photos = await Permission.photos.status;
      final videos = await Permission.videos.status;
      return photos.isGranted || videos.isGranted;
    } else {
      final status = await Permission.storage.status;
      return status.isGranted;
    }
  }

  static Future<bool> _isAndroid() async {
    return await Platform.isAndroid;
  }

  static Future<bool> _isAndroid13OrAbove() async {
    // 通过检查权限状态来判断
    final status = await Permission.photos.status;
    // 如果photos权限状态是limited或granted，说明是安卓13+
    return status == PermissionStatus.limited ||
        status == PermissionStatus.granted;
  }
}
