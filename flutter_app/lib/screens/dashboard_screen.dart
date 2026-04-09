import 'package:flutter/material.dart';
import 'home_screen.dart';
import 'progress_screen.dart';
import 'wrong_questions_screen.dart';
import 'study_plan_screen.dart';
import 'settings_screen.dart';
import 'models/geometry_model_screen.dart';
import 'models/knowledge_point_screen.dart';
import 'users/multi_user_screen.dart';
import '../theme/app_theme.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen>
    with SingleTickerProviderStateMixin {
  int _currentIndex = 0;
  late AnimationController _animationController;
  late Animation<double> _scaleAnimation;

  final List<Widget> _bottomNavScreens = [
    const HomeScreen(),
    const ProgressScreen(),
    const WrongQuestionsScreen(),
    const StudyPlanScreen(),
    const SettingsScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _animationController = AnimationController(
        vsync: this, duration: const Duration(milliseconds: 150));
    _scaleAnimation = Tween<double>(begin: 1.0, end: 0.9).animate(
        CurvedAnimation(parent: _animationController, curve: Curves.easeInOut));
  }

  @override
  void dispose() {
    _animationController.dispose();
    super.dispose();
  }

  void _onTabSelected(int index) {
    _animationController.forward().then((_) {
      setState(() => _currentIndex = index);
      _animationController.reverse();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: _bottomNavScreens[_currentIndex],
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
            color: AppTheme.cardColor, boxShadow: AppTheme.cardShadow),
        child: SafeArea(
          child: Container(
            height: 56,
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  _buildNavItem(
                      0, Icons.chat_bubble_outline, Icons.chat_bubble, '学习'),
                  _buildNavItem(
                      1, Icons.trending_up_outlined, Icons.trending_up, '成长'),
                  _buildNavItem(2, Icons.book_outlined, Icons.book, '错题本'),
                  _buildNavItem(
                      3, Icons.schedule_outlined, Icons.schedule, '计划'),
                  _buildNavItem(
                      4, Icons.settings_outlined, Icons.settings, '设置'),
                ]),
          ),
        ),
      ),
      drawer: _buildDrawer(context),
    );
  }

  Widget _buildNavItem(
      int index, IconData icon, IconData activeIcon, String label) {
    final isSelected = _currentIndex == index;
    return GestureDetector(
      onTap: () => _onTabSelected(index),
      child: AnimatedBuilder(
          animation: _scaleAnimation,
          builder: (context, child) => Transform.scale(
                scale: isSelected ? _scaleAnimation.value : 1.0,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                      color: isSelected
                          ? AppTheme.primaryLight
                          : Colors.transparent,
                      borderRadius: BorderRadius.circular(12)),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Icon(isSelected ? activeIcon : icon,
                        color: isSelected
                            ? AppTheme.primaryColor
                            : AppTheme.subtitleColor,
                        size: 24),
                    const SizedBox(height: 4),
                    Text(label,
                        style: TextStyle(
                            fontSize: 12,
                            color: isSelected
                                ? AppTheme.primaryColor
                                : AppTheme.subtitleColor,
                            fontWeight: isSelected
                                ? FontWeight.w600
                                : FontWeight.normal)),
                  ]),
                ),
              )),
    );
  }

  Widget _buildDrawer(BuildContext context) {
    return Container(
      width: 280,
      decoration: BoxDecoration(
          color: AppTheme.cardColor,
          borderRadius: const BorderRadius.only(
              topRight: Radius.circular(20), bottomRight: Radius.circular(20))),
      child: ListView(padding: EdgeInsets.zero, children: [
        Container(
          height: 160,
          padding: const EdgeInsets.all(20),
          decoration: const BoxDecoration(
              color: AppTheme.primaryColor,
              borderRadius: BorderRadius.only(topRight: Radius.circular(20))),
          child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(12)),
                    child: const Icon(Icons.school,
                        size: 32, color: Colors.white)),
                const SizedBox(height: 12),
                const Text('初中个性化学习',
                    style: TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.bold)),
                const Text('个性化学习系统',
                    style: TextStyle(color: Colors.white70, fontSize: 14)),
              ]),
        ),
        const SizedBox(height: 12),
        _buildDrawerItem(
            context,
            Icons.category,
            '知识要点',
            '查看各学科知识点',
            () => Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => const KnowledgePointScreen()))),
        _buildDrawerItem(
            context,
            Icons.category_outlined,
            '几何模型',
            '6大几何解题模型',
            () => Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => const GeometryModelScreen()))),
        _buildDrawerItem(
            context,
            Icons.people_outline,
            '多用户切换',
            '切换学习账号',
            () => Navigator.push(context,
                MaterialPageRoute(builder: (_) => const MultiUserScreen()))),
        const Divider(height: 32),
        _buildDrawerItem(
            context,
            Icons.info_outline,
            '关于',
            '版本信息',
            () => showAboutDialog(
                    context: context,
                    applicationName: '初中个性化学习',
                    applicationVersion: '1.0.0',
                    applicationIcon: const Icon(Icons.school, size: 48),
                    children: [
                      const Text(
                          '这是一个面向初中学生的个性化学习系统。\n\n功能包括：\n- 苏格拉底式AI引导学习\n- 能力评估与成长追踪\n- 错题本管理\n- 学习计划制定\n- 几何模型学习')
                    ])),
      ]),
    );
  }

  Widget _buildDrawerItem(BuildContext context, IconData icon, String title,
      String subtitle, VoidCallback onTap) {
    return Material(
        color: Colors.transparent,
        child: ListTile(
          leading: Icon(icon, color: AppTheme.primaryColor, size: 24),
          title: Text(title,
              style:
                  const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
          subtitle: Text(subtitle,
              style: TextStyle(fontSize: 12, color: AppTheme.subtitleColor)),
          onTap: onTap,
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ));
  }
}
