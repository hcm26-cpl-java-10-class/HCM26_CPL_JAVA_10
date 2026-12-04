package com.example.starter_project_2025.system.question.core.init;

import com.example.starter_project_2025.config.startup.StartupMutation;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.core.annotation.Order;

import com.example.starter_project_2025.system.question.core.dto.CodeSpecDTO;
import com.example.starter_project_2025.system.question.core.service.CodeSpecSupport;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionOption;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;

@Component
@Order(29) // The question bank must exist before ExamDataInitializer (31) on a fresh database.
@RequiredArgsConstructor
@StartupMutation
public class QuestionDataInitializer implements CommandLineRunner {

    private final QuestionRepository repository;

    @Override
    public void run(String... args) {
        if (repository.count() > 0) return;

        repository.save(make("Java là ngôn ngữ lập trình chạy dựa trên cơ chế nào dưới đây?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(2),
                "Biên dịch trực tiếp ra mã máy", "Chỉ thông dịch từng dòng lệnh", "Biên dịch ra bytecode rồi chạy trên máy ảo JVM", "Chạy trực tiếp trên trình duyệt"));

        repository.save(make("Từ khóa nào được dùng để ngăn một class không cho phép lớp khác kế thừa?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(1),
                "static", "final", "abstract", "private"));

        repository.save(make("Kiểu dữ liệu nào dưới đây KHÔNG phải là kiểu nguyên thủy (primitive type) trong Java?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(3),
                "int", "double", "boolean", "String"));

        repository.save(make("Để so sánh giá trị chuỗi của hai đối tượng String, phương thức nào tối ưu nhất?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(1),
                "==", "equals()", "compare()", "hashCode()"));

        repository.save(make("Lớp cha tối cao (gốc) của tất cả các class trong cấu trúc Java là lớp nào?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(1),
                "Class", "Object", "System", "Main"));

        repository.save(make("Khối lệnh 'finally' trong cấu trúc try-catch-finally sẽ được thực thi khi nào?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "java", Set.of(2),
                "Chỉ khi có ngoại lệ xảy ra", "Chỉ khi KHÔNG có ngoại lệ xảy ra", "Luôn luôn được thực thi dù có ngoại lệ hay không", "Chỉ khi hệ thống bị lỗi crash"));

        repository.save(make("Trong cấu trúc OOP của Java, một class có thể 'extends' trực tiếp cùng lúc bao nhiêu lớp?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(0),
                "Tối đa 1 lớp", "Không giới hạn số lượng", "Tối đa 2 lớp", "Phụ thuộc vào RAM"));

        repository.save(make("Sự khác biệt cốt lõi về cấu trúc dữ liệu giữa ArrayList và LinkedList là gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "java", Set.of(0),
                "ArrayList dùng mảng động, LinkedList dùng danh sách liên kết kép", "ArrayList chạy chậm hơn LinkedList khi tìm kiếm bằng index", "LinkedList không chứa được phần tử null", "ArrayList tốn bộ nhớ hơn LinkedList"));

        repository.save(make("Từ khóa 'super' trong lập trình hướng đối tượng Java được dùng để làm gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "java", Set.of(0),
                "Gọi constructor hoặc phương thức của lớp cha", "Tạo ra một thực thể siêu cấp", "Giải phóng vùng nhớ ngay lập tức", "Biến thuộc tính thành hằng số"));

        repository.save(make("Sự khác biệt lớn nhất giữa Checked Exception và Unchecked Exception là gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.HARD, "java", Set.of(1),
                "Checked xảy ra lúc runtime, Unchecked xảy ra lúc compile", "Checked bắt buộc phải xử lý bằng try-catch hoặc throws, Unchecked thì không bắt buộc", "Unchecked nghiêm trọng hơn Checked", "Java không hỗ trợ Unchecked Exception"));

        repository.save(make("Phương thức main nào dưới đây là điểm khởi đầu (entry point) chuẩn của ứng dụng Java?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(0),
                "public static void main(String[] args)", "public void start()", "public static int main()", "private static void main(String args)"));

        repository.save(make("Cơ chế Garbage Collection (GC) trong Java có vai trò chính là gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "java", Set.of(2),
                "Tăng tốc xử lý tính toán", "Tự động định dạng mã nguồn", "Tự động giải phóng vùng nhớ Heap không còn thực thể nào tham chiếu", "Mã hóa dữ liệu bộ nhớ"));

        repository.save(make("Hãy phân tích ý nghĩa và cách áp dụng 4 tính chất cơ bản của lập trình hướng đối tượng (OOP).", QuestionType.ESSAY, Difficulty.MEDIUM, "java", Set.of(),
                "Hãy trình bày rõ: Đóng gói, Kế thừa, Đa hình và Trừu tượng kèm theo ví dụ code minh họa."));

        repository.save(make("Trình bày sự khác biệt giữa Interface và Abstract Class từ phiên bản Java 8 trở đi.", QuestionType.ESSAY, Difficulty.MEDIUM, "java", Set.of(),
                "Phân tích sâu về khả năng đa kế thừa, phương thức default/static và mục đích thiết kế của từng loại."));

        repository.save(make("Hãy giải thích chi tiết về cơ chế hoạt động và lợi ích của vùng nhớ String Pool trong Java.", QuestionType.ESSAY, Difficulty.HARD, "java", Set.of(),
                "Phân biệt rõ việc khởi tạo chuỗi bằng String literal so với sử dụng từ khóa 'new String()'."));

        repository.save(make("Giải thích cơ chế hoạt động của từ khóa 'volatile' trong lập trình đa luồng (Multi-threading) Java.", QuestionType.ESSAY, Difficulty.HARD, "java", Set.of(),
                "Phân tích cách volatile giải quyết vấn đề bộ nhớ đệm (CPU Cache) và tính hiển thị dữ liệu (visibility) giữa các luồng."));

        repository.save(make("Điểm khác biệt cơ bản giữa HashMap và HashTable trong Java Collection Framework là gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "java", Set.of(1),
                "HashMap tốn nhiều bộ nhớ hơn HashTable", "HashMap cho phép khóa null và không đồng bộ, HashTable đồng bộ và không cho phép khóa null", "HashTable chạy nhanh hơn HashMap", "HashMap không thể duyệt bằng Iterator"));

        repository.save(make("Annotation nào biến một class thông thường thành một RESTful Web Controller trong Spring Boot?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(2),
                "@Controller", "@Service", "@RestController", "@Component"));

        repository.save(make("Annotation nào dùng để thực hiện cơ chế nhúng phụ thuộc tự động (Dependency Injection) của Spring?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(1),
                "@Inject", "@Autowired", "@Resource", "@Bean"));

        repository.save(make("Để đổi cổng chạy (port) mặc định của ứng dụng sang 8085, ta viết cấu hình nào trong application.properties?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(3),
                "port=8085", "app.port=8085", "spring.port=8085", "server.port=8085"));

        repository.save(make("Annotation @PathVariable được tích hợp nhằm mục đích gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "spring_boot", Set.of(0),
                "Trích xuất giá trị trực tiếp từ các tham số nằm trên đường dẫn URI", "Đọc dữ liệu JSON từ phần thân Request Body", "Lấy dữ liệu tham số dạng query string (?id=1)", "Khởi tạo bảng cơ sở dữ liệu"));

        repository.save(make("Đâu là giá trị vòng đời (Scope) mặc định của một Spring Bean khi được khởi tạo?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "spring_boot", Set.of(0),
                "Singleton", "Prototype", "Request", "Session"));

        repository.save(make("Annotation @Transactional dùng ở tầng Service có vai trò thương mại gì?", QuestionType.MULTIPLE_CHOICE, Difficulty.MEDIUM, "spring_boot", Set.of(2),
                "Chuyển đổi dữ liệu sang dạng nhị phân", "Mã hóa luồng dữ liệu", "Đảm bảo tính toàn vẹn dữ liệu, tự động rollback toàn bộ nếu phát sinh lỗi trong phiên giao dịch", "Tự động phân trang dữ liệu"));

        repository.save(make("Để đọc dữ liệu JSON gửi lên từ Client và chuyển thành DTO, ta đặt annotation nào trước tham số nhận?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(1),
                "@RequestParam", "@RequestBody", "@ModelAttribute", "@RequestHeader"));

        repository.save(make("Lớp JpaRepository cung cấp sẵn hàm nào để tìm kiếm bản ghi theo thuộc tính ID (Khóa chính)?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(2),
                "findAll()", "search()", "findById()", "getPrimary()"));

        repository.save(make("Cặp Annotation nào thường phối hợp để xây dựng bộ xử lý ngoại lệ tập trung (Global Exception Handling)?", QuestionType.MULTIPLE_CHOICE, Difficulty.HARD, "spring_boot", Set.of(3),
                "@Controller + @Catch", "@Component + @ExceptionHandler", "@Service + @ErrorAdvice", "@ControllerAdvice + @ExceptionHandler"));

        repository.save(make("Cấu hình bảo mật nào của Spring Security giúp chống lại lỗ hổng giả mạo yêu cầu chéo trang?", QuestionType.MULTIPLE_CHOICE, Difficulty.HARD, "spring_boot", Set.of(1),
                "CORS", "CSRF Token", "JWT Auth", "Basic Auth"));

        repository.save(make("Thư viện Lombok (với các nhãn như @Data, @Getter, @Setter) mang lại lợi ích lớn nhất nào?", QuestionType.MULTIPLE_CHOICE, Difficulty.EASY, "spring_boot", Set.of(0),
                "Giảm bớt mã lặp dòng (boilerplate code) như sinh thủ công getter, setter", "Tối ưu hóa tốc độ kết nối cơ sở dữ liệu", "Bắt các lỗi logic lúc runtime", "Tự động cấu hình bảo mật tài khoản"));

        repository.save(makeCoding("Viết hàm sum nhận hai số nguyên a và b, trả về tổng của chúng.",
                Difficulty.EASY, "sum", "int",
                new String[][]{{"a", "int"}, {"b", "int"}},
                new String[][]{
                        {"2", "3", "5"},
                        {"10", "20", "30"},
                        {"0", "0", "0"},
                        {"-5", "5", "0"},
                        {"-7", "-3", "-10"},
                        {"100", "250", "350"},
                        {"999", "1", "1000"},
                        {"-50", "20", "-30"},
                        {"12345", "55", "12400"},
                        {"7", "0", "7"}}));

        repository.save(makeCoding("Viết hàm isEven nhận số nguyên n, trả về true nếu n là số chẵn, ngược lại trả về false.",
                Difficulty.EASY, "isEven", "boolean",
                new String[][]{{"n", "int"}},
                new String[][]{
                        {"4", "true"},
                        {"7", "false"},
                        {"0", "true"},
                        {"1", "false"},
                        {"-2", "true"},
                        {"-3", "false"},
                        {"100", "true"},
                        {"99", "false"},
                        {"1000", "true"},
                        {"13", "false"}}));

        repository.save(makeCoding("Viết hàm maxOfThree nhận ba số nguyên a, b, c, trả về số lớn nhất trong ba số.",
                Difficulty.EASY, "maxOfThree", "int",
                new String[][]{{"a", "int"}, {"b", "int"}, {"c", "int"}},
                new String[][]{
                        {"1", "2", "3", "3"},
                        {"9", "4", "6", "9"},
                        {"5", "5", "5", "5"},
                        {"-1", "-2", "-3", "-1"},
                        {"0", "0", "1", "1"},
                        {"10", "-10", "0", "10"},
                        {"7", "7", "2", "7"},
                        {"100", "99", "101", "101"},
                        {"-5", "-5", "-4", "-4"},
                        {"3", "8", "8", "8"}}));

        repository.save(makeCoding("Viết hàm factorial nhận số nguyên n (0 <= n <= 15), trả về n! (giai thừa của n). Quy ước 0! = 1.",
                Difficulty.EASY, "factorial", "long",
                new String[][]{{"n", "int"}},
                new String[][]{
                        {"5", "120"},
                        {"3", "6"},
                        {"0", "1"},
                        {"1", "1"},
                        {"2", "2"},
                        {"4", "24"},
                        {"6", "720"},
                        {"10", "3628800"},
                        {"12", "479001600"},
                        {"15", "1307674368000"}}));

        repository.save(makeCoding("Viết hàm reverseString nhận chuỗi s, trả về chuỗi đảo ngược của s. Ví dụ: \"abc\" -> \"cba\".",
                Difficulty.EASY, "reverseString", "String",
                new String[][]{{"s", "String"}},
                new String[][]{
                        {"hello", "olleh"},
                        {"java", "avaj"},
                        {"a", "a"},
                        {"abc", "cba"},
                        {"racecar", "racecar"},
                        {"Level", "leveL"},
                        {"12345", "54321"},
                        {"OpenAI", "IAnepO"},
                        {"xyz", "zyx"},
                        {"Hello-World", "dlroW-olleH"}}));

        repository.save(makeCoding("Viết hàm sumArray nhận mảng số nguyên arr, trả về tổng tất cả phần tử của mảng.",
                Difficulty.EASY, "sumArray", "int",
                new String[][]{{"arr", "int[]"}},
                new String[][]{
                        {"1,2,3", "6"},
                        {"10,20,30,40", "100"},
                        {"5", "5"},
                        {"-1,-2,-3", "-6"},
                        {"0,0,0", "0"},
                        {"100,-50,25", "75"},
                        {"7,7,7,7", "28"},
                        {"1,2,3,4,5,6,7,8,9,10", "55"},
                        {"-10,10", "0"},
                        {"42,58", "100"}}));

        repository.save(makeCoding("Viết hàm countVowels nhận chuỗi s, trả về số nguyên âm (a, e, i, o, u) trong chuỗi, không phân biệt chữ hoa chữ thường.",
                Difficulty.EASY, "countVowels", "int",
                new String[][]{{"s", "String"}},
                new String[][]{
                        {"hello", "2"},
                        {"Java", "2"},
                        {"sky", "0"},
                        {"AEIOU", "5"},
                        {"programming", "3"},
                        {"rhythm", "0"},
                        {"Education", "5"},
                        {"bcd", "0"},
                        {"Queue", "4"},
                        {"Hello-World", "3"}}));

        repository.save(makeCoding("Viết hàm isPalindrome nhận chuỗi s (chỉ gồm chữ cái thường, không có khoảng trắng), trả về true nếu s đọc xuôi ngược giống nhau (palindrome).",
                Difficulty.MEDIUM, "isPalindrome", "boolean",
                new String[][]{{"s", "String"}},
                new String[][]{
                        {"level", "true"},
                        {"hello", "false"},
                        {"a", "true"},
                        {"abba", "true"},
                        {"abc", "false"},
                        {"racecar", "true"},
                        {"noon", "true"},
                        {"java", "false"},
                        {"madam", "true"},
                        {"ab", "false"}}));

        repository.save(makeCoding("Viết hàm fizzBuzz nhận số nguyên n (n >= 1). Trả về \"FizzBuzz\" nếu n chia hết cho cả 3 và 5; \"Fizz\" nếu chỉ chia hết cho 3; \"Buzz\" nếu chỉ chia hết cho 5; ngược lại trả về chính số n dạng chuỗi.",
                Difficulty.MEDIUM, "fizzBuzz", "String",
                new String[][]{{"n", "int"}},
                new String[][]{
                        {"3", "Fizz"},
                        {"5", "Buzz"},
                        {"15", "FizzBuzz"},
                        {"7", "7"},
                        {"1", "1"},
                        {"30", "FizzBuzz"},
                        {"9", "Fizz"},
                        {"10", "Buzz"},
                        {"14", "14"},
                        {"45", "FizzBuzz"}}));

        repository.save(makeCoding("Viết hàm isPrime nhận số nguyên n, trả về true nếu n là số nguyên tố, ngược lại trả về false. Lưu ý: số nhỏ hơn 2 không phải số nguyên tố.",
                Difficulty.MEDIUM, "isPrime", "boolean",
                new String[][]{{"n", "int"}},
                new String[][]{
                        {"7", "true"},
                        {"10", "false"},
                        {"2", "true"},
                        {"1", "false"},
                        {"0", "false"},
                        {"17", "true"},
                        {"25", "false"},
                        {"97", "true"},
                        {"100", "false"},
                        {"13", "true"}}));
    }

    /**
     * Cau hoi CODING (Java, kieu Coderbyte). params: {ten, kieu}. tests: moi dong = cac gia tri dau vao theo thu tu
     * tham so, phan tu cuoi la ket qua mong doi. 2 test dau hien thi cho sinh vien, cac test con lai an.
     */
    private Question makeCoding(String content, Difficulty diff, String functionName, String returnType,
                                String[][] params, String[][] tests) {
        CodeSpecDTO spec = new CodeSpecDTO();
        spec.setFunctionName(functionName);
        spec.setReturnType(returnType);
        for (String[] p : params) {
            CodeSpecDTO.Param param = new CodeSpecDTO.Param();
            param.setName(p[0]);
            param.setType(p[1]);
            spec.getParams().add(param);
        }
        for (int i = 0; i < tests.length; i++) {
            CodeSpecDTO.TestCase t = new CodeSpecDTO.TestCase();
            List<String> inputs = new ArrayList<>();
            for (int k = 0; k < tests[i].length - 1; k++) inputs.add(tests[i][k]);
            t.setInputs(inputs);
            t.setExpected(tests[i][tests[i].length - 1]);
            t.setVisible(i < CodeSpecSupport.VISIBLE_TESTS);
            spec.getTests().add(t);
        }
        Question q = new Question();
        q.setIsActive(true);
        q.setContent(content);
        q.setType(QuestionType.CODING);
        q.setDifficulty(diff);
        q.setTopic("java");
        q.setCodeSpec(CodeSpecSupport.toJson(spec));
        return q;
    }

    private Question make(String content, QuestionType type, Difficulty diff, String topic,
                          Set<Integer> correct, String... opts) {
        Question q = new Question();
        q.setIsActive(true);
        q.setContent(content);
        q.setType(type);
        q.setDifficulty(diff);
        q.setTopic(topic);
        for (int i = 0; i < opts.length; i++) {
            QuestionOption o = new QuestionOption();
            o.setContent(opts[i]);
            o.setCorrect(correct.contains(i));
            o.setQuestion(q);
            q.getOptions().add(o);
        }
        return q;
    }
}
