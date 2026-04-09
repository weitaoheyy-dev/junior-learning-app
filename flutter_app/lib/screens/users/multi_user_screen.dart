import 'package:flutter/material.dart';
import '../../services/api_service.dart';
import '../../services/config_service.dart';

class MultiUserScreen extends StatefulWidget {
  const MultiUserScreen({super.key});

  @override
  State<MultiUserScreen> createState() => _MultiUserScreenState();
}

class _MultiUserScreenState extends State<MultiUserScreen> {
  List<dynamic> _users = [];
  bool _isLoading = false;
  String? _currentUserId;

  @override
  void initState() {
    super.initState();
    _loadUsers();
  }

  Future<void> _loadUsers() async {
    setState(() => _isLoading = true);
    try {
      final result = await ApiService.getAllUsers();
      final config = await ConfigService.getConfig();

      if (result['success'] == true && mounted) {
        setState(() {
          _users = result['data'] ?? [];
          _currentUserId = config['userId']?.toString();
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('加载失败: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _switchUser(String userId) async {
    try {
      await ApiService.switchUser(userId);
      if (mounted) {
        setState(() => _currentUserId = userId);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('已切换用户')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('切换失败: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('多用户切换'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadUsers,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _users.isEmpty
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.people_outline,
                          size: 64, color: Colors.grey[400]),
                      const SizedBox(height: 16),
                      Text(
                        '暂无其他用户',
                        style: TextStyle(color: Colors.grey[600], fontSize: 16),
                      ),
                    ],
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _users.length,
                  itemBuilder: (context, index) {
                    final user = _users[index];
                    final userId = user['user_id']?.toString();
                    final isCurrentUser = userId == _currentUserId;

                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: ListTile(
                        leading: CircleAvatar(
                          backgroundColor: isCurrentUser
                              ? Theme.of(context).primaryColor
                              : Colors.grey[300],
                          child: Text(
                            (user['student_name'] ?? 'U')[0]
                                .toString()
                                .toUpperCase(),
                            style: TextStyle(
                              color:
                                  isCurrentUser ? Colors.white : Colors.black,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        title: Text(
                          user['student_name'] ?? '未知用户',
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        subtitle: Text(
                          isCurrentUser ? '当前用户' : '点击切换',
                          style: TextStyle(
                            color: isCurrentUser
                                ? Theme.of(context).primaryColor
                                : Colors.grey,
                          ),
                        ),
                        trailing: isCurrentUser
                            ? const Icon(Icons.check_circle,
                                color: Colors.green)
                            : const Icon(Icons.swap_horiz),
                        onTap:
                            isCurrentUser ? null : () => _switchUser(userId!),
                      ),
                    );
                  },
                ),
    );
  }
}
