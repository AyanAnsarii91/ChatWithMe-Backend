/**
 * Configuration Checker
 * Helps identify missing environment variables and configuration issues
 */

const checkTelegramConfig = () => {
  const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
  const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
  
  const issues = [];
  
  if (!TELEGRAM_TOKEN || TELEGRAM_TOKEN === 'YOUR_TELEGRAM_BOT_TOKEN') {
    issues.push('TELEGRAM_TOKEN is not configured');
  }
  
  if (!TELEGRAM_CHAT_ID || TELEGRAM_CHAT_ID === 'YOUR_TELEGRAM_CHAT_ID') {
    issues.push('TELEGRAM_CHAT_ID is not configured');
  }
  
  if (issues.length > 0) {
    console.error('❌ Telegram Configuration Issues:');
    issues.forEach(issue => console.error(`  - ${issue}`));
    console.error('\n📝 To fix these issues:');
    console.error('1. Create a Telegram bot using @BotFather');
    console.error('2. Get your bot token and chat ID');
    console.error('3. Set the environment variables:');
    console.error('   TELEGRAM_TOKEN=your_bot_token');
    console.error('   TELEGRAM_CHAT_ID=your_chat_id');
    return false;
  }
  
  console.log('✅ Telegram configuration is valid');
  return true;
};

const checkMongoConfig = () => {
  const MONGODB_URI = process.env.MONGODB_URI;
  
  if (!MONGODB_URI) {
    console.warn('⚠️ MONGODB_URI not set, using hardcoded connection string');
  }
  
  return true;
};

const checkAllConfig = () => {
  console.log('🔍 Checking configuration...');
  
  const telegramOk = checkTelegramConfig();
  const mongoOk = checkMongoConfig();
  
  if (!telegramOk) {
    console.error('❌ Configuration issues found. Status uploads may not work.');
    return false;
  }
  
  console.log('✅ All configuration checks passed');
  return true;
};

module.exports = {
  checkTelegramConfig,
  checkMongoConfig,
  checkAllConfig
};