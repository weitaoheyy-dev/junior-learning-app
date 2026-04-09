import 'dart:io';
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:open_filex/open_filex.dart';
import '../services/api_service.dart';
import '../services/config_service.dart';
import '../theme/app_theme.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _textController = TextEditingController();
  final _scrollController = ScrollController();
  bool _isLoading = false;
  String _currentSubject = 'mathematics';
  String _currentStep = 'pending';
  int? _sessionId;
  final List<ChatMessage> _messages = [];

  // 文件上传相关
  final List<FileItem> _selectedFiles = [];
  bool _isUploading = false;

  // 学科列表
  final List<Map<String, dynamic>> _subjects = [
    {
      'id': 'mathematics',
      'name': '数学',
      'icon': Icons.calculate,
      'color': AppTheme.primaryColor
    },
    {
      'id': 'english',
      'name': '英语',
      'icon': Icons.language,
      'color': AppTheme.successColor
    },
    {
      'id': 'chinese',
      'name': '语文',
      'icon': Icons.menu_book,
      'color': AppTheme.warningColor
    },
    {
      'id': 'history',
      'name': '历史',
      'icon': Icons.history_edu,
      'color': Colors.purple
    },
    {
      'id': 'politics',
      'name': '道法',
      'icon': Icons.gavel,
      'color': AppTheme.errorColor
    },
    {
      'id': 'interest',
      'name': '兴趣探索',
      'icon': Icons.explore,
      'color': Colors.teal
    },
  ];

  // 苏格拉底式引导问题
  final Map<String, List<String>> _stepQuestions = {
    'pre_check': ['请你先写出自己的解题尝试，或者标注出你卡在哪一步，没有尝试无法进入后续讲解。'],
    'reverse_deduction': [
      '请你明确说出，这道题要证明的最终结论是什么？',
      '要得到这个最终结论，你觉得最后一步需要用到什么定理/条件？',
      '要得到这个定理/条件成立，又需要什么前提条件？',
      '一直倒推下去，你找到哪个前提条件，是题目里已经给出的已知条件？',
    ],
    'forward_deduction': [
      '你这一步的结论是什么？',
      '这个结论离你要证的目标，近了哪一步？',
      '下一步你要做什么？为什么？',
    ],
    'model_summary': [
      '这道题属于我们学过的哪个几何模型？',
      '这个模型的解题入口的特征是什么？',
      '请你用一句话总结这类题的解题套路',
    ],
  };

  int _currentQuestionIndex = 0;

  @override
  void initState() {
    super.initState();
    _addSystemMessage('欢迎使用初中个性化学习系统！请选择学科，然后输入你的题目或问题。');
  }

  void _addSystemMessage(String content) {
    setState(() {
      _messages.add(ChatMessage(
          content: content, isUser: false, timestamp: DateTime.now()));
    });
    _scrollToBottom();
  }

  void _addUserMessage(String content, {List<FileItem>? files}) {
    setState(() {
      _messages.add(ChatMessage(
          content: content,
          isUser: true,
          timestamp: DateTime.now(),
          files: files));
    });
    _scrollToBottom();
  }

  void _scrollToBottom() {
    Future.delayed(const Duration(milliseconds: 100), () {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(_scrollController.position.maxScrollExtent,
            duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      }
    });
  }

  // 文件选择
  Future<void> _pickFiles() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: [
          'jpg',
          'jpeg',
          'png',
          'bmp',
          'webp',
          'pdf',
          'doc',
          'docx',
          'xls',
          'xlsx',
          'ppt',
          'pptx',
          'txt'
        ],
        allowMultiple: true,
      );

      if (result != null && result.files.isNotEmpty) {
        for (final file in result.files) {
          if (file.size > 50 * 1024 * 1024) {
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                  content: Text('${file.name} 超过50MB，无法上传'),
                  backgroundColor: AppTheme.errorColor));
            }
            continue;
          }
          setState(() {
            _selectedFiles.add(FileItem(
                name: file.name,
                path: file.path!,
                size: file.size,
                status: FileStatus.pending));
          });
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text('选择文件失败: $e'), backgroundColor: AppTheme.errorColor));
      }
    }
  }

  // 移除文件
  void _removeFile(int index) {
    setState(() => _selectedFiles.removeAt(index));
  }

  // 上传文件
  Future<void> _uploadFiles() async {
    if (_selectedFiles.isEmpty) return;
    setState(() => _isUploading = true);

    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      for (int i = 0; i < _selectedFiles.length; i++) {
        final file = _selectedFiles[i];
        setState(() => _selectedFiles[i] = FileItem(
            name: file.name,
            path: file.path,
            size: file.size,
            status: FileStatus.uploading));

        final result = await ApiService.uploadFile(file.path, file.name,
            sessionId: _sessionId?.toString(), userId: userId);

        setState(() {
          _selectedFiles[i] = FileItem(
              name: file.name,
              path: file.path,
              size: file.size,
              status: result['success'] == true
                  ? FileStatus.success
                  : FileStatus.failed,
              url: result['data']?['url']);
        });

        if (result['success'] != true && mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
              content: Text('${file.name} 上传失败'),
              backgroundColor: AppTheme.errorColor));
        }
      }

      final text = _textController.text.trim();
      if (_selectedFiles.any((f) => f.status == FileStatus.success)) {
        final uploadedFiles = _selectedFiles
            .where((f) => f.status == FileStatus.success)
            .toList();
        _addUserMessage(text.isEmpty ? '[已上传文件]' : text, files: uploadedFiles);
        setState(() => _selectedFiles.clear());
        _textController.clear();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text('上传出错: $e'), backgroundColor: AppTheme.errorColor));
      }
    } finally {
      setState(() => _isUploading = false);
    }
  }

  // 发送消息
  Future<void> _sendMessage() async {
    final message = _textController.text.trim();
    if (message.isEmpty && _selectedFiles.isEmpty) return;

    if (_selectedFiles.isNotEmpty) {
      await _uploadFiles();
      return;
    }

    _addUserMessage(message);
    _textController.clear();
    setState(() => _isLoading = true);

    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      if (_sessionId == null) {
        final sessionResult = await ApiService.createSession(userId, message,
            subject: _currentSubject);
        if (sessionResult['success'] == true) {
          _sessionId = sessionResult['data']['sessionId'];
          _currentStep = 'pre_check';
          _addSystemMessage(_stepQuestions['pre_check']![0]);
        } else {
          _addSystemMessage('创建会话失败，请检查网络连接。');
        }
      } else {
        await _processUserInput(message, userId);
      }
    } catch (e) {
      _addSystemMessage('发生错误: $e');
    } finally {
      setState(() => _isLoading = false);
    }
  }

  Future<void> _processUserInput(String input, String userId) async {
    switch (_currentStep) {
      case 'pre_check':
        await ApiService.updateSessionStep(
            _sessionId.toString(), 'reverse_deduction');
        _currentStep = 'reverse_deduction';
        _currentQuestionIndex = 0;
        _addSystemMessage(
            _stepQuestions['reverse_deduction']![_currentQuestionIndex]);
        break;
      case 'reverse_deduction':
        _currentQuestionIndex++;
        if (_currentQuestionIndex <
            _stepQuestions['reverse_deduction']!.length) {
          _addSystemMessage(
              _stepQuestions['reverse_deduction']![_currentQuestionIndex]);
        } else {
          await ApiService.updateSessionStep(
              _sessionId.toString(), 'forward_deduction');
          _currentStep = 'forward_deduction';
          _currentQuestionIndex = 0;
          _addSystemMessage('很好！现在请你按照正向推导的步骤，一步一步写出推导过程。');
        }
        break;
      case 'forward_deduction':
        final aiResult = await ApiService.getAiResponse(_sessionId.toString(),
            'forward_deduction', {'studentInput': input});
        if (aiResult['success'] == true) {
          _addSystemMessage(aiResult['data']['aiResponse'] ?? '请继续思考下一步。');
          _addSystemMessage('推导是否完成？如果完成，请输入"完成"进入总结环节。');
        }
        if (input.contains('完成') || input.contains('结束')) {
          await ApiService.updateSessionStep(
              _sessionId.toString(), 'model_summary');
          _currentStep = 'model_summary';
          _currentQuestionIndex = 0;
          _addSystemMessage(
              _stepQuestions['model_summary']![_currentQuestionIndex]);
        }
        break;
      case 'model_summary':
        _currentQuestionIndex++;
        if (_currentQuestionIndex < _stepQuestions['model_summary']!.length) {
          _addSystemMessage(
              _stepQuestions['model_summary']![_currentQuestionIndex]);
        } else {
          await ApiService.updateSessionStep(_sessionId.toString(), 'finished');
          _currentStep = 'finished';
          _addSystemMessage('恭喜你完成了这道题的学习！你的学习记录已保存。');
          _sessionId = null;
          _currentStep = 'pending';
        }
        break;
      default:
        final aiResult = await ApiService.getAiResponse(
            _sessionId?.toString() ?? '0',
            _currentStep,
            {'studentInput': input, 'subject': _currentSubject});
        if (aiResult['success'] == true) {
          _addSystemMessage(aiResult['data']['aiResponse'] ?? '请继续思考。');
        }
    }
  }

  void _startNewSession() {
    setState(() {
      _messages.clear();
      _sessionId = null;
      _currentStep = 'pending';
      _currentQuestionIndex = 0;
      _selectedFiles.clear();
    });
    _addSystemMessage('已开始新的学习会话。请选择学科，然后输入你的题目。');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundColor,
      appBar: AppBar(
        title: Row(children: [
          Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(8)),
              child: const Icon(Icons.school, size: 20)),
          const SizedBox(width: 8),
          Text(_subjects.firstWhere((s) => s['id'] == _currentSubject)['name']),
        ]),
        actions: [
          IconButton(
              icon: const Icon(Icons.add_circle_outline),
              onPressed: _startNewSession,
              tooltip: '新会话')
        ],
      ),
      body: Column(children: [
        // 学科选择栏
        Container(
            height: 56,
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: _subjects.length,
              itemBuilder: (context, index) {
                final subject = _subjects[index];
                final isSelected = subject['id'] == _currentSubject;
                return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: Material(
                      color: isSelected
                          ? subject['color']
                          : AppTheme.inputFillColor,
                      borderRadius: BorderRadius.circular(AppTheme.tagRadius),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(AppTheme.tagRadius),
                        onTap: () =>
                            setState(() => _currentSubject = subject['id']),
                        child: Padding(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 16, vertical: 8),
                            child:
                                Row(mainAxisSize: MainAxisSize.min, children: [
                              Icon(subject['icon'],
                                  size: 18,
                                  color: isSelected
                                      ? Colors.white
                                      : subject['color']),
                              const SizedBox(width: 6),
                              Text(subject['name'],
                                  style: TextStyle(
                                      color: isSelected
                                          ? Colors.white
                                          : AppTheme.subtitleColor,
                                      fontWeight: isSelected
                                          ? FontWeight.w600
                                          : FontWeight.normal)),
                            ])),
                      ),
                    ));
              },
            )),

        // 聊天消息列表
        Expanded(
            child: _messages.isEmpty
                ? Center(
                    child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                        Icon(Icons.chat_bubble_outline,
                            size: 64, color: Colors.grey[400]),
                        const SizedBox(height: 16),
                        Text('输入题目开始学习',
                            style: TextStyle(
                                fontSize: 18, color: Colors.grey[600])),
                        const SizedBox(height: 8),
                        Text('系统将引导你逐步解题',
                            style: TextStyle(
                                fontSize: 14, color: Colors.grey[500])),
                      ]))
                : ListView.builder(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: _messages.length,
                    itemBuilder: (context, index) =>
                        _buildMessageBubble(_messages[index]))),

        // 文件预览列表
        if (_selectedFiles.isNotEmpty)
          Container(
              height: 80,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: ListView.builder(
                scrollDirection: Axis.horizontal,
                itemCount: _selectedFiles.length,
                itemBuilder: (context, index) =>
                    _buildFilePreviewCard(_selectedFiles[index], index),
              )),

        // 输入区域
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
              color: AppTheme.cardColor, boxShadow: AppTheme.cardShadow),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Row(children: [
              // 上传按钮
              GestureDetector(
                  onTap: _isUploading ? null : _pickFiles,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 150),
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                        color:
                            _isUploading ? Colors.grey : AppTheme.primaryColor,
                        shape: BoxShape.circle),
                    child: _isUploading
                        ? const SizedBox(
                            width: 24,
                            height: 24,
                            child: CircularProgressIndicator(
                                color: Colors.white, strokeWidth: 2))
                        : const Icon(Icons.folder_outlined,
                            color: Colors.white, size: 24),
                  )),
              const SizedBox(width: 12),
              // 输入框
              Expanded(
                  child: Container(
                      constraints: const BoxConstraints(maxHeight: 100),
                      child: TextField(
                          controller: _textController,
                          decoration: InputDecoration(
                              hintText: '输入你的题目或回答...',
                              hintStyle: TextStyle(color: Colors.grey[400]),
                              filled: true,
                              fillColor: AppTheme.inputFillColor,
                              border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(
                                      AppTheme.buttonRadius),
                                  borderSide: BorderSide.none),
                              contentPadding: const EdgeInsets.symmetric(
                                  horizontal: 16, vertical: 12)),
                          maxLines: null,
                          textInputAction: TextInputAction.send,
                          onSubmitted: (_) => _sendMessage()))),
              const SizedBox(width: 12),
              // 发送按钮
              GestureDetector(
                  onTap: (_textController.text.trim().isEmpty &&
                              _selectedFiles.isEmpty) ||
                          _isLoading
                      ? null
                      : _sendMessage,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 150),
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                        color: (_textController.text.trim().isEmpty &&
                                _selectedFiles.isEmpty)
                            ? Colors.grey[300]
                            : AppTheme.primaryColor,
                        shape: BoxShape.circle),
                    child: _isLoading
                        ? const SizedBox(
                            width: 24,
                            height: 24,
                            child: CircularProgressIndicator(
                                color: Colors.white, strokeWidth: 2))
                        : const Icon(Icons.send, color: Colors.white, size: 24),
                  )),
            ]),
          ]),
        ),
      ]),
    );
  }

  Widget _buildFilePreviewCard(FileItem file, int index) {
    final isImage = ['jpg', 'jpeg', 'png', 'bmp', 'webp']
        .contains(file.name.split('.').last.toLowerCase());
    final isUploading = file.status == FileStatus.uploading;
    final isSuccess = file.status == FileStatus.success;
    final isFailed = file.status == FileStatus.failed;

    return Container(
      width: 120,
      margin: const EdgeInsets.only(right: 8),
      decoration: BoxDecoration(
          color: AppTheme.cardColor,
          borderRadius: BorderRadius.circular(AppTheme.cardRadius),
          border: Border.all(color: Colors.grey[200]!)),
      child: Stack(children: [
        Padding(
            padding: const EdgeInsets.all(8),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (isImage && file.path.isNotEmpty)
                ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: Image.file(File(file.path),
                        width: 60, height: 40, fit: BoxFit.cover))
              else
                Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                        color: _getFileColor(file.name).withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8)),
                    child: Icon(_getFileIcon(file.name),
                        color: _getFileColor(file.name), size: 24)),
              const SizedBox(height: 4),
              Text(file.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11)),
              Text(_formatFileSize(file.size),
                  style: TextStyle(fontSize: 10, color: Colors.grey[500])),
            ])),
        Positioned(
            top: 4,
            right: 4,
            child: GestureDetector(
                onTap: () => _removeFile(index),
                child: Container(
                    width: 20,
                    height: 20,
                    decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.5),
                        shape: BoxShape.circle),
                    child: const Icon(Icons.close,
                        color: Colors.white, size: 14)))),
        if (isUploading)
          Positioned.fill(
              child: Container(
                  decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.7),
                      borderRadius: BorderRadius.circular(AppTheme.cardRadius)),
                  child: const Center(
                      child: CircularProgressIndicator(strokeWidth: 2)))),
        if (isSuccess)
          Positioned(
              bottom: 4,
              right: 4,
              child: Container(
                  width: 20,
                  height: 20,
                  decoration: const BoxDecoration(
                      color: AppTheme.successColor, shape: BoxShape.circle),
                  child:
                      const Icon(Icons.check, color: Colors.white, size: 14))),
        if (isFailed)
          Positioned(
              bottom: 4,
              right: 4,
              child: GestureDetector(
                  onTap: () => setState(() => _selectedFiles[index] = FileItem(
                      name: file.name,
                      path: file.path,
                      size: file.size,
                      status: FileStatus.pending)),
                  child: Container(
                      width: 20,
                      height: 20,
                      decoration: const BoxDecoration(
                          color: AppTheme.errorColor, shape: BoxShape.circle),
                      child: const Icon(Icons.refresh,
                          color: Colors.white, size: 14)))),
      ]),
    );
  }

  Widget _buildMessageBubble(ChatMessage message) {
    final isUser = message.isUser;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
          crossAxisAlignment:
              isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start,
          children: [
            Text(
                '${message.timestamp.hour.toString().padLeft(2, '0')}:${message.timestamp.minute.toString().padLeft(2, '0')}',
                style: TextStyle(fontSize: 11, color: Colors.grey[400])),
            const SizedBox(height: 4),
            Row(
                mainAxisAlignment:
                    isUser ? MainAxisAlignment.end : MainAxisAlignment.start,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  if (!isUser)
                    const Padding(
                        padding: EdgeInsets.only(right: 8),
                        child: CircleAvatar(
                            radius: 16,
                            backgroundColor: AppTheme.primaryLight,
                            child: Icon(Icons.smart_toy,
                                size: 18, color: AppTheme.primaryColor))),
                  Flexible(
                      child: Container(
                    constraints: BoxConstraints(
                        maxWidth: MediaQuery.of(context).size.width * 0.75),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                        color:
                            isUser ? AppTheme.primaryColor : AppTheme.cardColor,
                        borderRadius: BorderRadius.only(
                            topLeft:
                                const Radius.circular(AppTheme.bubbleRadius),
                            topRight:
                                const Radius.circular(AppTheme.bubbleRadius),
                            bottomLeft: Radius.circular(
                                isUser ? AppTheme.bubbleRadius : 4),
                            bottomRight: Radius.circular(
                                isUser ? 4 : AppTheme.bubbleRadius)),
                        boxShadow: AppTheme.cardShadow),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (message.files != null &&
                              message.files!.isNotEmpty) ...[
                            ...message.files!
                                .map((f) => _buildFileMessageItem(f)),
                            const SizedBox(height: 8)
                          ],
                          if (message.content.isNotEmpty)
                            Text(message.content,
                                style: TextStyle(
                                    color: isUser
                                        ? Colors.white
                                        : AppTheme.titleColor,
                                    fontSize: 15)),
                        ]),
                  )),
                  if (isUser)
                    const Padding(
                        padding: EdgeInsets.only(left: 8),
                        child: CircleAvatar(
                            radius: 16,
                            backgroundColor: AppTheme.primaryColor,
                            child: Icon(Icons.person,
                                size: 18, color: Colors.white))),
                ]),
          ]),
    );
  }

  Widget _buildFileMessageItem(FileItem file) {
    final isImage = ['jpg', 'jpeg', 'png', 'bmp', 'webp']
        .contains(file.name.split('.').last.toLowerCase());
    return GestureDetector(
      onTap: () {
        if (file.url != null) OpenFilex.open(file.url!);
      },
      child: Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(_getFileIcon(file.name), color: Colors.white, size: 20),
            const SizedBox(width: 8),
            Flexible(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    file.name,
                    style: const TextStyle(color: Colors.white, fontSize: 12),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    _formatFileSize(file.size),
                    style: TextStyle(color: Colors.white70, fontSize: 10),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Color _getFileColor(String fileName) {
    final ext = fileName.split('.').last.toLowerCase();
    switch (ext) {
      case 'pdf':
        return Colors.red;
      case 'doc':
      case 'docx':
        return Colors.blue;
      case 'xls':
      case 'xlsx':
        return Colors.green;
      case 'ppt':
      case 'pptx':
        return Colors.orange;
      default:
        return Colors.grey;
    }
  }

  IconData _getFileIcon(String fileName) {
    final ext = fileName.split('.').last.toLowerCase();
    switch (ext) {
      case 'pdf':
        return Icons.picture_as_pdf;
      case 'doc':
      case 'docx':
        return Icons.description;
      case 'xls':
      case 'xlsx':
        return Icons.table_chart;
      case 'ppt':
      case 'pptx':
        return Icons.slideshow;
      case 'txt':
        return Icons.text_snippet;
      case 'jpg':
      case 'jpeg':
      case 'png':
      case 'bmp':
      case 'webp':
        return Icons.image;
      default:
        return Icons.insert_drive_file;
    }
  }

  String _formatFileSize(int bytes) {
    if (bytes < 1024) return '$bytes B';
    if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  }

  @override
  void dispose() {
    _textController.dispose();
    _scrollController.dispose();
    super.dispose();
  }
}

class ChatMessage {
  final String content;
  final bool isUser;
  final DateTime timestamp;
  final List<FileItem>? files;
  ChatMessage(
      {required this.content,
      required this.isUser,
      required this.timestamp,
      this.files});
}

class FileItem {
  final String name;
  final String path;
  final int size;
  final FileStatus status;
  final String? url;
  FileItem(
      {required this.name,
      required this.path,
      required this.size,
      required this.status,
      this.url});
}

enum FileStatus { pending, uploading, success, failed }
