import 'package:flutter/material.dart';
import 'screens/config_screen.dart';
import 'screens/dashboard_screen.dart';
import 'services/config_service.dart';
import 'theme/app_theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ConfigService.init();
  runApp(const JuniorLearningApp());
}

class JuniorLearningApp extends StatelessWidget {
  const JuniorLearningApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '初中个性化学习',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: FutureBuilder<bool>(
        future: ConfigService.isConfigured(),
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            );
          }
          return snapshot.data == true
              ? const DashboardScreen()
              : const ConfigScreen();
        },
      ),
    );
  }
}
